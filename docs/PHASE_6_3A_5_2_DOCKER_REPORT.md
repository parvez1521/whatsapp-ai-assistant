# Phase 6.3A.5.2 Docker inventory and build report

## Inventory

| Item | Observed state |
| --- | --- |
| Docker client/server | 29.9.0 / 29.5.2 |
| Compose CLI | `docker-compose` 5.8.1; the `docker compose` subcommand is unavailable |
| Images | 97 total, 13 active, 92.71 GB total; 67.48 GB shown reclaimable by Docker |
| Containers | 19 total, 1 active, 4 GB shown reclaimable |
| Volumes | 22 total, 3 active, 918.2 MB total; 719.9 MB shown reclaimable |
| Build cache | 0 B; no project-owned cache to remove |
| Buildx | Unavailable |
| Isolated PostgreSQL | `wa-phase632-postgres-1`, running/healthy, host binding `127.0.0.1:55439` |
| PostgreSQL data volume | `wa-phase632_postgres-data`, still mounted at `/var/lib/postgresql/data` |
| Restored app image | `wa-phase632-app:latest`, image `sha256:cd4487ac2a241977eb961c1b47c5de7b7d7aee00cad402253bc508e968832f8b` |
| Restored worker image | `wa-phase632-worker:latest`, image `sha256:797d757302382e538c3e25589a4e59c1c0128eda141602d5240d33f77584dcec` |

The host had about 5.7 GB free in Docker storage at the end of the prior recovery attempt. Although Docker labels many images and volumes reclaimable, they span other projects and ownership cannot be established as this application's disposable build data. No prune or unrelated image/volume/container removal is safe. The previously tagged application images and the isolated database volume remain preserved.

## Actions and result

- Confirmed `docker-compose --env-file /tmp/wa-phase632-isolated.env -p wa-phase632 config -q` succeeds.
- Rechecked PostgreSQL health, volume mount and both restored image tags.
- Did not run another web or worker image build because there is no owned build cache and no safe storage cleanup scope. This is a storage/ownership blocker, not a successful Docker verification.
- Did not run a prune, remove tagged images, remove volumes or containers, or deploy publicly.

The app and worker images still need safe rebuilds when sufficient dedicated capacity is available. App HTTP health and worker container health were not verified in this phase.
