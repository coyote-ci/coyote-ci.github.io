---
title: 'Introducing Coyote CI'
description: 'Meet Coyote CI, an open-source, self-hosted platform built around scalable execution, AI agent workflows, and native artifact management.'
author: 'Bryan Choate'
publishedAt: '2026-12-15'
slug: introducing-coyote-ci
tags: []
draft: false
---

Continuous integration is one of the most important pieces of modern engineering infrastructure - it validates our changes, builds our software, produces our artifacts, and provides the foundation for how we deliver applications to production, but the environment in which CI operates has undergone two fundamental transformations recently:

Throughout the 2010s, organizations increasingly migrated from traditional data centers to globally distributed cloud infrastructure. Elastic computing, containerization, and distributed architectures fundamentally changed how we build, deploy, and operate software. Scalability and resilience became architectural expectations instead of afterthoughts.

The early 2020s changed the environment again with the emergence of generative AI. What started as better code completion and conversational assistance has evolved into increasingly agentic participation throughout the SDLC. AI agents are writing code, investigating failures, running tests, and participating in engineering workflows that were once exclusively human-driven.

The first transformation changed where and how our software runs; the second is changing how — and by whom — it's being developed.

What would continuous integration look like if we designed it around both of these realities from the beginning?

That question led to Coyote CI.

![Modern problems require modern solutions](/images/blog/modern-problems.gif)

Coyote is an open-source, self-hosted continuous integration and artifact management platform built around three foundational principles: scalable execution, first-class support for AI agents, and native artifact lifecycle management.

## Designed to scale

A CI platform shouldn't be a bottleneck for the engineering org it supports.

Different workloads have different requirements: a formatting check might need minimal resources, while a heavy compilation, integration test suite, or multi-architecture container build might need substantially more compute and memory. Coyote separates the control plane from build execution; workers consume durable execution jobs, allowing build capacity to grow independently of the application serving the API and user interface.

Pipelines describe relationships between steps through dependency graphs, allowing independent work to execute concurrently instead of forcing every build into a predetermined sequence.

Coyote supports Docker and Kubernetes execution backends, giving teams flexibility in how they provision and operate their build infrastructure. Kubernetes resource profiles allow operators to provide workload-specific execution resources without requiring developers to manage the underlying infrastructure themselves.

Durable execution state is another fundamental design consideration: build progress shouldn't exist exclusively in the memory of a single process, so workers use persisted execution state, claims, and leases to coordinate work.

Scalability isn't just about running more builds simultaneously; it's also about making the platform easier to operate, understand, and recover as the workloads it supports become more complex.

## Built for developers and AI agents

The way developers interact with engineering infrastructure is changing.

AI coding agents can already write code, execute tests, investigate failures, and propose fixes. CI should be a natural extension of that workflow, instead of a separate system that requires human intervention at every step.

Consider a coding agent implementing a feature. It should be able to submit a build, monitor its progress, identify a failed step, retrieve the relevant logs, investigate the failure, and validate a correction; it shouldn't need to scrape a dashboard or ask a developer to copy an error message into a conversation.

Coyote treats programmatic interaction as a fundamental part of the developer experience. Its REST API, command-line interface, structured output, and MCP integration provide foundations for connecting CI directly to agent-driven development workflows.

The web interface remains important, especially for visualizing pipelines, investigating complex failures, and managing platform configuration, but it shouldn't be the only effective way to interact with the system.

As agents take on increasingly complex engineering tasks, continuous integration becomes an essential feedback mechanism in the software development lifecycle. Build results, execution logs, test outcomes, and artifact metadata provide agents with the information they need to evaluate their changes and determine their next actions.

By making these capabilities accessible through programmatic interfaces, Coyote enables agents to participate directly in existing engineering workflows while operating within the same authorization and governance boundaries as human developers. AI-assisted development shouldn't require a separate CI platform; it should be a first-class capability of the platform developers already use.

## Artifacts are more than build outputs

A successful build is rarely the end of a software delivery workflow.

It produces something: a binary, a package, a container image, a Helm chart, a test report, a static website, or another asset that will be consumed elsewhere. Those outputs have a lifecycle that extends beyond the build that created them. They may need to be identified, downloaded, verified, promoted, deployed, or consumed by another pipeline. They may need to remain available long after the original build has completed.

Coyote incorporates artifact management directly into its architecture.

A logical artifact package can contain multiple concrete instances produced by different builds. Those instances retain their relationship to the producing build and source revision. Immutable versions identify specific outputs, while moving channels allow consumers to follow a deliberately selected version.

Artifacts can also participate in downstream build workflows. A producer can publish an artifact that triggers a consumer job, connecting pipelines through the outputs they produce.

For applications composed of several deliverables, Coyote supports coordinated application releases. A release can describe a collection of versioned artifacts and container images, with completion determined by the availability of its expected outputs. This distinction matters: a successful compilation isn't necessarily a successfully published application release.

By treating artifacts as first-class citizens, Coyote aims to connect continuous integration more naturally with the rest of the software delivery lifecycle.

## Open source and self-hosted

Coyote is distributed under the Apache 2.0 license.

Organizations should be able to operate their CI infrastructure in environments appropriate to their security, compliance, performance, and cost requirements. Self-hosting also gives teams control over where their source code is processed, where their artifacts are stored, and how their execution infrastructure is configured.

Our ambition is for Coyote to serve individual developers, small engineering teams, and organizations operating complex developer platforms, without imposing a particular infrastructure provider or operating model.

## Help shape Coyote

Coyote is still in its early stages of development - while much of the foundational architecture is in place, we're working toward our first MVP and aren't recommending Coyote for production adoption just yet. At this stage, we're looking for contributors who share our vision for the next generation of open source continuous integration infrastructure.

Whether your interests lie in distributed systems, build infrastructure, developer experience, artifact management, security, or AI-assisted engineering, there's an opportunity to influence the direction of the project.

Contributions don't have to be code. Architectural discussions, feedback from experimenting with Coyote, integration ideas, documentation improvements, and perspectives from operating CI infrastructure at scale are equally welcome.

If you're interested in contributing or exploring what we've built so far:

- [Explore the source code on GitHub](https://github.com/coyote-ci/coyote-ci)
- [Browse open issues](https://github.com/coyote-ci/coyote-ci/issues)
- [Learn how to get involved](https://coyote-ci.com/community/)
- [Explore the documentation](https://coyote-ci.com/docs/)
- [Run your first build](https://coyote-ci.com/docs/getting-started/)

We're building a continuous integration platform for the way software is developed today — and for the way we believe it'll be developed tomorrow.

We'd welcome your help building it.

**Continuous integration, rethought.**
