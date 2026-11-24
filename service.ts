import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { appConfig } from "./config";

export interface FargateServiceArgs {
    vpcId: pulumi.Input<string>;
    privateSubnetIds: pulumi.Input<pulumi.Input<string>[]>;
    clusterArn: pulumi.Input<string>;
    clusterName: pulumi.Input<string>;
    targetGroupArn: pulumi.Input<string>;
    albSecurityGroupId: pulumi.Input<string>;
}

export class FargateMicroservice extends pulumi.ComponentResource {
    public readonly serviceName: pulumi.Output<string>;
    public readonly taskDefinitionArn: pulumi.Output<string>;
    public readonly taskSecurityGroupId: pulumi.Output<string>;

    constructor(name: string, args: FargateServiceArgs, opts?: pulumi.ComponentResourceOptions) {
        super("custom:app:FargateMicroservice", name, {}, opts);

        // 1. CloudWatch Log Group with 30-day retention
        const logGroup = new aws.cloudwatch.LogGroup(`${name}-logs`, {
            name: `/ecs/${name}-${appConfig.environment}`,
            retentionInDays: 30,
            tags: {
                Environment: appConfig.environment,
                ManagedBy: "Pulumi",
            },
        }, { parent: this });

        // 2. IAM Task Execution Role (Allows ECS to pull images and write logs)
        const executionRole = new aws.iam.Role(`${name}-execution-role`, {
            assumeRolePolicy: JSON.stringify({
                Version: "2012-10-17",
                Statement: [{
                    Action: "sts:AssumeRole",
                    Effect: "Allow",
                    Principal: { Service: "ecs-tasks.amazonaws.com" },
                }],
            }),
            tags: { Environment: appConfig.environment },
        }, { parent: this });

        new aws.iam.RolePolicyAttachment(`${name}-execution-policy`, {
            role: executionRole.name,
            policyArn: "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy",
        }, { parent: this });

        // 3. IAM Task Role (Permissions for application itself)
        const taskRole = new aws.iam.Role(`${name}-task-role`, {
            assumeRolePolicy: JSON.stringify({
                Version: "2012-10-17",
                Statement: [{
                    Action: "sts:AssumeRole",
                    Effect: "Allow",
                    Principal: { Service: "ecs-tasks.amazonaws.com" },
                }],
            }),
            tags: { Environment: appConfig.environment },
        }, { parent: this });

        // 4. Dedicated Security Group for Fargate Tasks (Only allows ingress from ALB SG)
        const taskSecurityGroup = new aws.ec2.SecurityGroup(`${name}-task-sg`, {
            vpcId: args.vpcId,
            description: "Allow inbound traffic exclusively from Application Load Balancer",
            ingress: [{
                protocol: "tcp",
                fromPort: appConfig.containerPort,
                toPort: appConfig.containerPort,
                securityGroups: [args.albSecurityGroupId],
                description: "Ingress strictly from ALB",
            }],
            egress: [{
                protocol: "-1",
                fromPort: 0,
                toPort: 0,
                cidrBlocks: ["0.0.0.0/0"],
                description: "Egress for AWS API calls via NAT Gateway",
            }],
            tags: {
                Name: `${name}-task-sg`,
                Environment: appConfig.environment,
            },
        }, { parent: this });
        this.taskSecurityGroupId = taskSecurityGroup.id;

        // 5. ECS Fargate Task Definition with hardened security settings
        const taskDefinition = new aws.ecs.TaskDefinition(`${name}-task-def`, {
            family: `${name}-${appConfig.environment}`,
            cpu: appConfig.cpu.toString(),
            memory: appConfig.memory.toString(),
            networkMode: "awsvpc",
            requiresCompatibilities: ["FARGATE"],
            executionRoleArn: executionRole.arn,
            taskRoleArn: taskRole.arn,
            containerDefinitions: pulumi.all([logGroup.name, taskRole.arn]).apply(([logGroupName]) => JSON.stringify([{
                name: "app",
                image: appConfig.containerImage,
                essential: true,
                portMappings: [{
                    containerPort: appConfig.containerPort,
                    hostPort: appConfig.containerPort,
                    protocol: "tcp",
                }],
                logConfiguration: {
                    logDriver: "awslogs",
                    options: {
                        "awslogs-group": logGroupName,
                        "awslogs-region": aws.config.region || "us-east-1",
                        "awslogs-stream-prefix": "ecs",
                    },
                },
                readonlyRootFilesystem: false,
                environment: [
                    { name: "NODE_ENV", value: appConfig.environment },
                    { name: "PORT", value: appConfig.containerPort.toString() },
                ],
            }])),
            tags: { Environment: appConfig.environment },
        }, { parent: this });
        this.taskDefinitionArn = taskDefinition.arn;

        // 6. ECS Fargate Service
        const service = new aws.ecs.Service(`${name}-service`, {
            cluster: args.clusterArn,
            taskDefinition: taskDefinition.arn,
            desiredCount: appConfig.desiredCount,
            launchType: "FARGATE",
            networkConfiguration: {
                subnets: args.privateSubnetIds,
                securityGroups: [taskSecurityGroup.id],
                assignPublicIp: false, // Strict private placement
            },
            loadBalancers: [{
                targetGroupArn: args.targetGroupArn,
                containerName: "app",
                containerPort: appConfig.containerPort,
            }],
            deploymentController: {
                type: "ECS",
            },
            deploymentCircuitBreaker: {
                enable: true,
                rollback: true,
            },
            tags: {
                Name: `${name}-service`,
                Environment: appConfig.environment,
            },
        }, { parent: this });
        this.serviceName = service.name;

        // 7. Auto Scaling Target and Policies
        const autoScalingTarget = new aws.appautoscaling.Target(`${name}-asg-target`, {
            maxCapacity: appConfig.maxCapacity,
            minCapacity: appConfig.minCapacity,
            resourceId: pulumi.interpolate`service/${args.clusterName}/${service.name}`,
            scalableDimension: "ecs:service:DesiredCount",
            serviceNamespace: "ecs",
        }, { parent: this });

        // CPU Utilization Policy
        new aws.appautoscaling.Policy(`${name}-cpu-policy`, {
            policyType: "TargetTrackingScaling",
            resourceId: autoScalingTarget.resourceId,
            scalableDimension: autoScalingTarget.scalableDimension,
            serviceNamespace: autoScalingTarget.serviceNamespace,
            targetTrackingScalingPolicyConfiguration: {
                targetValue: appConfig.targetCpuUtilization,
                predefinedMetricSpecification: {
                    predefinedMetricType: "ECSServiceAverageCPUUtilization",
                },
                scaleInCooldown: 300,
                scaleOutCooldown: 60,
            },
        }, { parent: this });

        // Memory Utilization Policy
        new aws.appautoscaling.Policy(`${name}-memory-policy`, {
            policyType: "TargetTrackingScaling",
            resourceId: autoScalingTarget.resourceId,
            scalableDimension: autoScalingTarget.scalableDimension,
            serviceNamespace: autoScalingTarget.serviceNamespace,
            targetTrackingScalingPolicyConfiguration: {
                targetValue: appConfig.targetMemoryUtilization,
                predefinedMetricSpecification: {
                    predefinedMetricType: "ECSServiceAverageMemoryUtilization",
                },
                scaleInCooldown: 300,
                scaleOutCooldown: 60,
            },
        }, { parent: this });

        this.registerOutputs({
            serviceName: this.serviceName,
            taskDefinitionArn: this.taskDefinitionArn,
            taskSecurityGroupId: this.taskSecurityGroupId,
        });
    }
}
