# ⚡ Pulumi TypeScript AWS ECS Fargate Enterprise Microservice

<div align="center">

[![Status](https://img.shields.io/badge/status-production--ready-brightgreen?style=for-the-badge&logo=git)]()
[![Domain](https://img.shields.io/badge/domain-Serverless--Containers--%26--IaC-blueviolet?style=for-the-badge)]()
[![Pulumi](https://img.shields.io/badge/Pulumi-TypeScript-8b5cf6?style=for-the-badge&logo=pulumi)](https://www.pulumi.com)
[![AWS ECS Fargate](https://img.shields.io/badge/AWS-ECS%20Fargate-FF9900?style=for-the-badge&logo=amazon-aws)](https://aws.amazon.com/fargate/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)
[![Security Hardened](https://img.shields.io/badge/security-hardened-red?style=for-the-badge&logo=shield)]()

**Engineered by [Tayyab Masood](https://github.com/tayyabmasood911)**  
*Cloud Solutions Architect & DevOps Platform Engineer*

</div>

---

## 📋 Executive Overview

**pulumi-typescript-aws-ecs-fargate** delivers an enterprise-grade, serverless container platform engineered in TypeScript using Pulumi. By abstracting modern containerized infrastructure into clean, reusable object-oriented components, this repository provisions a multi-AZ AWS ECS Fargate cluster with an Application Load Balancer (ALB), multi-layer security group chaining, CloudWatch Container Insights telemetry, and automated dual-metric Target Tracking Autoscaling.

### Key Architectural Tenets
- **Serverless Compute (Zero EC2 Overhead):** AWS Fargate completely removes node management, kernel patching, and AMI maintenance burdens.
- **Strict Private Isolation:** ECS tasks run exclusively in private isolated subnets with no public IPs. Ingress is restricted via security group references exclusively from the ALB.
- **High-Velocity TypeScript IaC:** Strong typing, compile-time validation, IDE autocomplete, and modular Pulumi ComponentResources (`FargateMicroservice`).
- **Resilient Elastic Autoscaling:** Automated horizontal scaling based on CloudWatch CPU and Memory utilization thresholds with configurable scale-in and scale-out cooldowns.

---

## 🏛️ Architecture Blueprint

The diagram below illustrates the network boundary, ALB ingress, private task distribution across availability zones, and security governance:

![Architecture Blueprint](docs/architecture.svg)

---

## 🚀 Key Features

| Capability | Specification | Architectural Value |
| :--- | :--- | :--- |
| **Serverless Orchestration** | AWS ECS Fargate (`awsvpc` network mode) | Eliminates EC2 cluster maintenance and guarantees dedicated microVM isolation |
| **Multi-AZ Ingress** | Dual-subnet Application Load Balancer | High-availability HTTP/HTTPS traffic balancing with automatic health checking |
| **Zero-Trust Security Chaining** | Security Group Reference Ingress | Container ports are reachable strictly from the ALB security group ID |
| **Target Tracking AutoScaling** | AWS Application Auto Scaling (70% CPU / 70% RAM) | Dynamic scaling between 2 and 10 container tasks based on real-time traffic |
| **Observability & Logging** | AWS CloudWatch Logs + Container Insights | Deep diagnostics, per-container metric breakdown, and centralized log capture |
| **Deployment Circuit Breaker** | ECS Rolling Update with Auto-Rollback | Automatically reverts deployments if new tasks fail health checks |

---

## 📂 Repository Structure

```tree
pulumi-typescript-aws-ecs-fargate/
├── .github/
│   └── workflows/
│       └── ci.yml                 # Automated TypeScript build and test workflow
├── config/
│   └── production.env.example     # Configuration environment template
├── docs/
│   └── architecture.svg           # High-clarity vector architecture visual (White theme)
├── scripts/
│   └── healthcheck.sh             # Runtime healthcheck automation
├── tests/
│   └── test_validation.py         # Automated pytest test validation suite
├── .gitattributes                 # Git line endings and linguist configurations
├── LICENSE                        # MIT License
├── Makefile                       # Developer lifecycle command targets
├── Pulumi.yaml                    # Pulumi project metadata definition
├── Pulumi.dev.yaml.example        # Sample stack configuration file
├── config.ts                      # Strongly typed stack configuration parser
├── index.ts                       # Core stack entrypoint (VPC, ALB, Cluster)
├── package.json                   # Modern Node.js dependencies and scripts
├── service.ts                     # Reusable FargateMicroservice ComponentResource
├── tsconfig.json                  # TypeScript compiler options
└── README.md                      # Comprehensive production documentation
```

---

## ⚡ Quick Start Guide

### Prerequisites
- [Node.js](https://nodejs.org/) (`>= 18.x`) and `npm`
- [Pulumi CLI](https://www.pulumi.com/docs/get-started/install/) (`>= 3.100.0`)
- AWS CLI configured with active credentials:
  ```bash
  aws sts get-caller-identity
  ```

### Step 1: Clone Repository
```bash
git clone https://github.com/tayyabmasood911/pulumi-typescript-aws-ecs-fargate.git
cd pulumi-typescript-aws-ecs-fargate
```

### Step 2: Install Node Dependencies
```bash
npm install
```

### Step 3: Initialize Stack
```bash
pulumi stack init dev
cp Pulumi.dev.yaml.example Pulumi.dev.yaml
```

### Step 4: Preview Stack Changes
```bash
pulumi preview
```

### Step 5: Deploy to AWS
```bash
pulumi up --yes
```

Upon completion, Pulumi exports the public ALB URL:
```bash
Outputs:
  albUrl: "http://alb-production-xxxx.us-east-1.elb.amazonaws.com"
```

---

## ⚙️ Configuration Reference

| Key | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `environment` | `string` | `"production"` | Deployment environment name |
| `containerImage` | `string` | `"nginx:alpine"` | OCI container image to deploy |
| `containerPort` | `number` | `8080` | Port exposed by application container |
| `cpu` | `number` | `512` | Fargate vCPU allocation (256, 512, 1024, 2048) |
| `memory` | `number` | `1024` | Fargate memory allocation in MB |
| `desiredCount` | `number` | `2` | Initial baseline task replica count |
| `minCapacity` | `number` | `2` | Minimum task replica count for autoscaling |
| `maxCapacity` | `number` | `10` | Maximum task replica count for autoscaling |
| `targetCpuUtilization` | `number` | `70` | Target tracking metric threshold for CPU (%) |

---

## 🧪 Verification & Automated Testing

Run the validation suite via `make` or `pytest`:

```bash
# Execute unit and structure tests
make test

# Or run pytest directly
pytest tests/test_validation.py -v
```

### Healthcheck Script
Verify environment readiness:
```bash
bash scripts/healthcheck.sh
```

---

## 🔒 Security & Least-Privilege Controls

1. **Role Separation:** Execution Role manages infrastructure actions (ECR pull, CloudWatch log streams) while Task Role only receives application-level permissions.
2. **Private Network Subnets:** Fargate tasks never receive public IPv4 addresses; all egress traffic routes via AWS NAT Gateways.
3. **Defense-in-Depth Security Groups:** Inbound access to tasks is strictly bounded to the Application Load Balancer security group ID.
4. **Responsible Disclosure:** For vulnerability reporting, refer to [SECURITY.md](SECURITY.md).

---

## 👤 Author & Maintainer

**Tayyab Masood**
- GitHub: [@tayyabmasood911](https://github.com/tayyabmasood911)
- LinkedIn: [Tayyab Masood](https://www.linkedin.com/in/tayyabmasood911)
- Portfolio Showcase: [cloud-devops-portfolio](https://github.com/tayyabmasood911/cloud-devops-portfolio)

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
