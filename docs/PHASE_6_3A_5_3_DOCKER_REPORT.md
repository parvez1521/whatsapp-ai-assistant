# Phase 6.3A.5.3 Docker storage and build report

## Inventory

| Resource | State |
| --- | --- |
| Docker client/server | 29.9.0 / 29.5.2 |
| Compose | `docker-compose` 5.8.1; `docker compose` subcommand unavailable |
| Builder | `docker buildx` and `docker builder` commands unavailable; `docker build` reports the legacy builder |
| Images | 97 total, 13 active, 92.71 GB; Docker reports 67.48 GB reclaimable across shared images |
| Containers | 19 total, one active, 4 GB reported reclaimable |
| Volumes | 22 total, 3 active, 918.3 MB total; 719.9 MB reported reclaimable across projects |
| Build cache | 0 B reported; no owned cache can be established |
| Docker backing filesystem | 98 GB total, 88 GB used, 5.7 GB free (94%) |
| Retained PostgreSQL | `wa-phase632-postgres-1`, running and healthy on `127.0.0.1:55439` |
| Retained DB volume | `wa-phase632_postgres-data`, still mounted at `/var/lib/postgresql/data` |
| Existing app image | `wa-phase632-app:latest`, `cd4487ac2a24`, 1.83 GB |
| Existing worker image | `wa-phase632-worker:latest`, `797d75730238`, 1.52 GB |

The preserved final image sizes total about 3.35 GB. A safe build also needs temporary dependency, builder and generated layers. Earlier concurrent and sequential builds exhausted storage at comparable free capacity. The legacy builder lacks buildx/BuildKit controls and its intermediate ownership cannot be separated from unrelated projects. Although Docker reports substantial reclaimable storage, those objects include unrelated images, containers and volumes.

## Decision

No image build or cleanup was attempted. Safe target capacity is estimated at **about 10 GB free** before building both images, including roughly 3.35 GB of final outputs plus builder headroom; that is an estimate, not a measured exact minimum. About 4.3 GB more free space is needed to reach that headroom. There is no project-owned cache or artifact scope that can be removed safely.

Both previously tagged images, the isolated PostgreSQL container and volume, unrelated projects, and user files remain preserved. No prune, volume removal, container removal, public deployment or factory reset occurred. App/worker image build and runtime health verification remain blocked by Docker storage and unavailable BuildKit tooling.
