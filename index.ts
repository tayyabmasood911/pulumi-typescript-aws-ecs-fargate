import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";
import { appConfig } from "./config";
import { FargateMicroservice } from "./service";

// 1. Availability Zones
const azs = aws.getAvailabilityZones({ state: "available" });

// 2. Production VPC
const vpc = new aws.ec2.Vpc("production-vpc", {
    cidrBlock: appConfig.vpcCidr,
    enableDnsHostnames: true,
    enableDnsSupport: true,
    tags: {
        Name: `vpc-${appConfig.environment}`,
        Environment: appConfig.environment,
        ManagedBy: "Pulumi",
    },
});

// 3. Public Subnets (For ALB and NAT Gateway)
const publicSubnetA = new aws.ec2.Subnet("public-subnet-a", {
    vpcId: vpc.id,
    cidrBlock: "10.0.1.0/24",
    availabilityZone: azs.then(z => z.names[0]),
    mapPublicIpOnLaunch: true,
    tags: { Name: `public-subnet-a-${appConfig.environment}` },
});

const publicSubnetB = new aws.ec2.Subnet("public-subnet-b", {
    vpcId: vpc.id,
    cidrBlock: "10.0.2.0/24",
    availabilityZone: azs.then(z => z.names[1]),
    mapPublicIpOnLaunch: true,
    tags: { Name: `public-subnet-b-${appConfig.environment}` },
});

// 4. Internet Gateway & Public Routing
const igw = new aws.ec2.InternetGateway("vpc-igw", {
    vpcId: vpc.id,
    tags: { Name: `igw-${appConfig.environment}` },
});

const publicRouteTable = new aws.ec2.RouteTable("public-rt", {
    vpcId: vpc.id,
    routes: [{
        cidrBlock: "0.0.0.0/0",
        gatewayId: igw.id,
    }],
    tags: { Name: `public-rt-${appConfig.environment}` },
});

new aws.ec2.RouteTableAssociation("public-rta-a", {
    subnetId: publicSubnetA.id,
    routeTableId: publicRouteTable.id,
});

new aws.ec2.RouteTableAssociation("public-rta-b", {
    subnetId: publicSubnetB.id,
    routeTableId: publicRouteTable.id,
});

// 5. NAT Gateway for secure outbound access
const eipA = new aws.ec2.Eip("nat-eip-a", {
    domain: "vpc",
    tags: { Name: `nat-eip-a-${appConfig.environment}` },
});

const natGatewayA = new aws.ec2.NatGateway("nat-gw-a", {
    subnetId: publicSubnetA.id,
    allocationId: eipA.id,
    tags: { Name: `nat-gw-a-${appConfig.environment}` },
});

// 6. Private Subnets (For Fargate Tasks)
const privateSubnetA = new aws.ec2.Subnet("private-subnet-a", {
    vpcId: vpc.id,
    cidrBlock: "10.0.10.0/24",
    availabilityZone: azs.then(z => z.names[0]),
    mapPublicIpOnLaunch: false,
    tags: { Name: `private-subnet-a-${appConfig.environment}` },
});

const privateSubnetB = new aws.ec2.Subnet("private-subnet-b", {
    vpcId: vpc.id,
    cidrBlock: "10.0.20.0/24",
    availabilityZone: azs.then(z => z.names[1]),
    mapPublicIpOnLaunch: false,
    tags: { Name: `private-subnet-b-${appConfig.environment}` },
});

const privateRouteTable = new aws.ec2.RouteTable("private-rt", {
    vpcId: vpc.id,
    routes: [{
        cidrBlock: "0.0.0.0/0",
        natGatewayId: natGatewayA.id,
    }],
    tags: { Name: `private-rt-${appConfig.environment}` },
});

new aws.ec2.RouteTableAssociation("private-rta-a", {
    subnetId: privateSubnetA.id,
    routeTableId: privateRouteTable.id,
});

new aws.ec2.RouteTableAssociation("private-rta-b", {
    subnetId: privateSubnetB.id,
    routeTableId: privateRouteTable.id,
});

// 7. Security Group for Application Load Balancer
const albSecurityGroup = new aws.ec2.SecurityGroup("alb-sg", {
    vpcId: vpc.id,
    description: "Public ingress for ALB",
    ingress: [{
        protocol: "tcp",
        fromPort: 80,
        toPort: 80,
        cidrBlocks: ["0.0.0.0/0"],
        description: "HTTP traffic from Internet",
    }],
    egress: [{
        protocol: "-1",
        fromPort: 0,
        toPort: 0,
        cidrBlocks: ["0.0.0.0/0"],
        description: "Allow all outbound traffic",
    }],
    tags: {
        Name: `alb-sg-${appConfig.environment}`,
        Environment: appConfig.environment,
    },
});

// 8. Application Load Balancer & Target Group
const alb = new aws.lb.LoadBalancer("app-alb", {
    loadBalancerType: "application",
    internal: false,
    securityGroups: [albSecurityGroup.id],
    subnets: [publicSubnetA.id, publicSubnetB.id],
    enableDeletionProtection: false,
    tags: {
        Name: `alb-${appConfig.environment}`,
        Environment: appConfig.environment,
    },
});

const targetGroup = new aws.lb.TargetGroup("app-tg", {
    vpcId: vpc.id,
    port: appConfig.containerPort,
    protocol: "HTTP",
    targetType: "ip",
    healthCheck: {
        enabled: true,
        path: "/",
        port: appConfig.containerPort.toString(),
        protocol: "HTTP",
        healthyThreshold: 3,
        unhealthyThreshold: 3,
        timeout: 5,
        interval: 30,
        matcher: "200-399",
    },
    tags: {
        Name: `tg-${appConfig.environment}`,
        Environment: appConfig.environment,
    },
});

new aws.lb.Listener("http-listener", {
    loadBalancerArn: alb.arn,
    port: 80,
    protocol: "HTTP",
    defaultActions: [{
        type: "forward",
        targetGroupArn: targetGroup.arn,
    }],
});

// 9. ECS Cluster with Container Insights
const cluster = new aws.ecs.Cluster("fargate-cluster", {
    name: `fargate-cluster-${appConfig.environment}`,
    settings: [{
        name: "containerInsights",
        value: "enabled",
    }],
    tags: {
        Name: `cluster-${appConfig.environment}`,
        Environment: appConfig.environment,
    },
});

// 10. Instantiate Fargate Microservice
const microservice = new FargateMicroservice("api-service", {
    vpcId: vpc.id,
    privateSubnetIds: [privateSubnetA.id, privateSubnetB.id],
    clusterArn: cluster.arn,
    clusterName: cluster.name,
    targetGroupArn: targetGroup.arn,
    albSecurityGroupId: albSecurityGroup.id,
});

// Stack Exports
export const vpcId = vpc.id;
export const albDnsName = alb.dnsName;
export const albUrl = pulumi.interpolate`http://${alb.dnsName}`;
export const clusterName = cluster.name;
export const clusterArn = cluster.arn;
export const serviceName = microservice.serviceName;
export const taskSecurityGroupId = microservice.taskSecurityGroupId;
