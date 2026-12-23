---
title: Docker Compose
description: Install Coyote CI on a dedicated Docker host from a published release.
---

## First installation

Follow the [single-host Docker Compose guide](https://github.com/coyote-ci/deployment-examples/blob/2e88e838e16f0032e68c9200c2e7fffaa9905ba9/compose/single-host-compose.md) for prerequisites, isolated evaluation, and authenticated installation. Choose an exact product version from the [release index](/releases/). The installer was verified offline with `0.0.91`.

For a first installation, follow the guide's directory and site-selection instructions before downloading the installer. In the new install directory, set `VERSION` to the product release you selected, then download the pinned installer as a file:

```sh
EXAMPLES_COMMIT=2e88e838e16f0032e68c9200c2e7fffaa9905ba9
curl --proto '=https' --proto-redir '=https' -fSLo install-assets.sh \
  "https://raw.githubusercontent.com/coyote-ci/deployment-examples/$EXAMPLES_COMMIT/compose/install-assets.sh"
```

Inspect the file before running `sh install-assets.sh "$VERSION" "$EXAMPLES_COMMIT"`. It takes the Compose assets from the product commit recorded in the release manifest and the installation guide and acceptance tools from the pinned examples commit. Neither repository needs to be checked out.

Keep disabled-auth evaluation on loopback.

## Authenticated deployment

For a shared site, follow the guide's [authenticated deployment](https://github.com/coyote-ci/deployment-examples/blob/2e88e838e16f0032e68c9200c2e7fffaa9905ba9/compose/single-host-compose.md#authenticated-deployment) instructions.

### Multiple OIDC Providers

See the [product provider registration reference](https://github.com/coyote-ci/coyote-ci/blob/main/backend/docs/oidc-provider-registration.md).

## Storage and trust

See the guide's [storage and trust](https://github.com/coyote-ci/deployment-examples/blob/2e88e838e16f0032e68c9200c2e7fffaa9905ba9/compose/single-host-compose.md#storage-and-trust) section.

## Maintenance and recovery

For an existing installation, use the documentation matching its release and the guide's [maintenance and recovery](https://github.com/coyote-ci/deployment-examples/blob/2e88e838e16f0032e68c9200c2e7fffaa9905ba9/compose/single-host-compose.md#maintenance-and-recovery) section. Do not initialize a new site over existing state.
