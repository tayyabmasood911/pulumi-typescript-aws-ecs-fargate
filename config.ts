import * as pulumi from "@pulumi/pulumi";

const config = new pulumi.Config();

export const appConfig = {
    environment: config.get("environment") || "production",
    vpcCidr: config.get("vpcCidr") || "10.0.0.0/16",
    containerImage: config.get("containerImage") || "nginx:alpine",
    containerPort: config.getNumber("containerPort") || 8080,
    cpu: config.getNumber("cpu") || 512,
    memory: config.getNumber("memory") || 1024,
    desiredCount: config.getNumber("desiredCount") || 2,
    minCapacity: config.getNumber("minCapacity") || 2,
    maxCapacity: config.getNumber("maxCapacity") || 10,
    targetCpuUtilization: config.getNumber("targetCpuUtilization") || 70,
    targetMemoryUtilization: config.getNumber("targetMemoryUtilization") || 70,
};
