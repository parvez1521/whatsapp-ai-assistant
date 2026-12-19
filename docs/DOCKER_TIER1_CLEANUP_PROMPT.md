# Docker Tier 1 safe cleanup — owner approved 2026-12-18 00:18 IST

Execute exactly, in order. Report exact output numbers after each step.

1. Read-only inventory first, save to docs/DOCKER_INVENTORY_2026-12-18.md:
   - docker system df -v
   - docker images (repository:tag, size, created)
   - docker ps -a (names, image, status, size)
   - docker volume ls (names only)
2. Remove ONLY whatsapp-ai-web:phase654-test (docker rmi). If a stopped
   container from this project blocks it, remove that exact container by
   name first, then the image. Report freed space via docker system df.
3. Remove dangling images only: docker image prune -f (WITHOUT -a).
   Report how many and freed space.
4. Remove stopped containers belonging to THIS project only, by exact
   name from the inventory (names containing wa-phase632 test/smoke or
   phase654). NEVER remove wa-phase632-postgres-1 or any running
   container. No docker container prune.
5. Final docker system df. If free space >= 6 GB, build
   whatsapp-ai-worker:phase654-test, then rebuild
   whatsapp-ai-web:phase654-test, run brief container smoke checks on the
   isolated Compose network, stop/remove test containers, then remove
   both temp images and report final free space.
   If free < 6 GB after Tier 1, stop and report; do not delete more.
6. Update docs/DEVELOPMENT_PROGRESS.md Phase 6.3A.5.4 section with exact
   results: what was removed (names+sizes), freed GB, worker build and
   smoke outcome.

HARD RULES: no docker system prune, no image prune -a, no volume prune,
no compose down -v, never touch volumes, never touch localhost:5432,
never remove wa-phase632-app / wa-phase632-worker images, no deploy/push,
no real WhatsApp messages.
