# Docker Inventory — 2026-12-18 (Pre-Tier-1 Cleanup)

Captured read-only before any cleanup actions. Overlay filesystem at capture: `98G` size, `94G` used, `0` avail (`100%`).

## `docker system df -v`

```text
Images space usage:

REPOSITORY                              TAG                      IMAGE ID       CREATED         SIZE      SHARED SIZE   UNIQUE SIZE   CONTAINERS
whatsapp-ai-web                         phase654-test            2a6078159473   10 hours ago    1.86GB    349.5MB       1.507GB       0
<none>                                  <none>                   769343a1b1e3   10 hours ago    2.04GB    349.5MB       1.687GB       0
<none>                                  <none>                   c428d4c222df   10 hours ago    1.91GB    363.4MB       1.545GB       0
<none>                                  <none>                   6f49c155612b   10 hours ago    2.27GB    363.4MB       1.904GB       0
<none>                                  <none>                   8b9b615ad60b   18 hours ago    364MB     363.4MB       591.7kB       0
wa-phase632-app                         latest                   cd4487ac2a24   21 hours ago    1.83GB    1.833GB       46.28kB       0
<none>                                  <none>                   f74d38fd6e15   21 hours ago    1.83GB    1.833GB       46.08kB       0
wa-phase632-worker                      latest                   797d75730238   21 hours ago    1.52GB    1.524GB       33.09kB       0
<none>                                  <none>                   b727e46b51c7   21 hours ago    1.52GB    1.524GB       32.89kB       0
<none>                                  <none>                   988e4b110146   21 hours ago    1.91GB    1.73GB        183.5MB       0
<none>                                  <none>                   86746e7da3b0   21 hours ago    1.74GB    1.73GB        6.76MB        0
<none>                                  <none>                   3d011ea85067   33 hours ago    1.83GB    349.5MB       1.483GB       0
wa-phase632-migrate                     latest                   32403ed0723c   34 hours ago    1.89GB    1.691GB       201.1MB       1
<none>                                  <none>                   674e147e4369   34 hours ago    1.83GB    349.5MB       1.484GB       0
<none>                                  <none>                   ae9ed7832321   34 hours ago    1.52GB    1.523GB       1.061MB       0
<none>                                  <none>                   09a01b1c2dec   34 hours ago    1.89GB    1.691GB       201.5MB       0
<none>                                  <none>                   c32e3ec592e0   36 hours ago    1.83GB    349.5MB       1.482GB       0
<none>                                  <none>                   b02b7a1c2411   37 hours ago    1.52GB    1.523GB       958.8kB       0
<none>                                  <none>                   ad47669080e8   37 hours ago    1.89GB    1.708GB       182.8MB       0
<none>                                  <none>                   28a31d0f3a15   37 hours ago    1.71GB    1.708GB       6.497MB       0
<none>                                  <none>                   e58e0c3c1558   37 hours ago    1.83GB    349.5MB       1.482GB       0
<none>                                  <none>                   949cfcc056a5   37 hours ago    1.52GB    1.523GB       958.7kB       0
<none>                                  <none>                   ce0374450664   37 hours ago    1.89GB    1.691GB       196.6MB       0
<none>                                  <none>                   3643ce51ebc9   37 hours ago    1.89GB    1.691GB       194.6MB       0
<none>                                  <none>                   f503c28140b8   37 hours ago    1.89GB    1.691GB       194.5MB       0
<none>                                  <none>                   180fc72b0e48   37 hours ago    1.71GB    1.691GB       20.08MB       1
wa-phase63a-qa-app                      latest                   6b246e2bd264   40 hours ago    1.83GB    349.5MB       1.48GB        0
<none>                                  <none>                   adaed7373e5b   40 hours ago    1.88GB    1.691GB       194.1MB       0
<none>                                  <none>                   c352d652f7f9   40 hours ago    1.83GB    349.5MB       1.48GB        0
wa-phase63a-qa-worker                   latest                   f0bc0fa90e39   40 hours ago    1.52GB    1.519GB       4.705MB       0
wa-phase63a-qa-migrate                  latest                   8ccd16505d9c   40 hours ago    1.88GB    1.691GB       193.6MB       0
<none>                                  <none>                   adcd41366893   40 hours ago    1.71GB    1.691GB       18.55MB       1
wa-phase62-qa-app                       latest                   3bfb8d0af78f   42 hours ago    1.82GB    349.5MB       1.474GB       1
wa-phase62-qa-worker                    latest                   52a384b25bcd   42 hours ago    1.52GB    1.519GB       4.261MB       1
wa-phase62-qa-migrate                   latest                   b451188f575f   42 hours ago    1.88GB    1.691GB       186.8MB       1
<none>                                  <none>                   89143dc92cc0   42 hours ago    1.82GB    349.5MB       1.472GB       0
<none>                                  <none>                   3aa99da71d83   42 hours ago    1.52GB    1.519GB       3.898MB       0
<none>                                  <none>                   60ab2b620268   42 hours ago    1.88GB    1.691GB       185.3MB       0
whatsapp-ai-phase61-web                 latest                   9ba58aa3574b   42 hours ago    1.82GB    349.5MB       1.466GB       0
whatsapp-ai-phase61-worker              latest                   e971a24d3aca   42 hours ago    1.52GB    1.519GB       3.553MB       0
<none>                                  <none>                   8987d4e49659   42 hours ago    2GB       350.1MB       1.654GB       0
<none>                                  <none>                   42b9d1080f8e   42 hours ago    2GB       350.1MB       1.654GB       0
<none>                                  <none>                   ad251aa0df19   42 hours ago    1.87GB    366.7MB       1.507GB       0
<none>                                  <none>                   2e592ea727f5   43 hours ago    1.71GB    1.694GB       11.57MB       0
<none>                                  <none>                   de6cbdffc11c   43 hours ago    2.24GB    363.9MB       1.871GB       0
<none>                                  <none>                   e350cf3483c0   43 hours ago    2.24GB    363.9MB       1.871GB       0
phase53bvalidation-migrate              latest                   30b3105df7b2   45 hours ago    1.85GB    363.4MB       1.486GB       0
<none>                                  <none>                   1016ead98197   45 hours ago    2.23GB    349.5MB       1.878GB       0
<none>                                  <none>                   4c36397ebdd3   45 hours ago    1.85GB    363.4MB       1.486GB       0
<none>                                  <none>                   cb1660a1d399   45 hours ago    2.23GB    363.4MB       1.864GB       0
phase53bvalidation-app                  latest                   b69a0262c8ae   45 hours ago    1.79GB    349.5MB       1.438GB       0
<none>                                  <none>                   96c36ec162f8   45 hours ago    1.85GB    1.684GB       166MB         0
whatsapp-ai-receptionist-app            latest                   b95f0889568f   45 hours ago    1.79GB    349.5MB       1.437GB       0
phase53bvalidation-worker               latest                   a03e9d26b81a   45 hours ago    1.51GB    1.514GB       712.3kB       0
<none>                                  <none>                   de8bdb790cf5   45 hours ago    2GB       350.1MB       1.646GB       0
<none>                                  <none>                   f455c23bdd71   45 hours ago    2GB       350.1MB       1.646GB       0
<none>                                  <none>                   997801eff61c   45 hours ago    1.85GB    363.4MB       1.486GB       0
<none>                                  <none>                   ace89d6d4d86   45 hours ago    1.69GB    1.684GB       10.68MB       0
<none>                                  <none>                   db4e47a4482c   45 hours ago    2.23GB    363.9MB       1.863GB       0
<none>                                  <none>                   ad82da80416b   45 hours ago    2.23GB    363.9MB       1.863GB       0
<none>                                  <none>                   45950cd95c83   46 hours ago    1.51GB    1.514GB       684.3kB       0
<none>                                  <none>                   632466ecae57   46 hours ago    2GB       349.5MB       1.646GB       0
<none>                                  <none>                   8867cdab7e68   46 hours ago    1.69GB    1.684GB       10.52MB       0
<none>                                  <none>                   cb1bbaad3f48   46 hours ago    2.23GB    363.4MB       1.866GB       0
codex-phase52-app                       latest                   0efbd4a2264a   2 days ago      1.79GB    349.5MB       1.436GB       1
<none>                                  <none>                   f2041c8b4595   2 days ago      1.85GB    1.684GB       165MB         0
codex-phase52-worker                    latest                   97548de80b26   2 days ago      1.51GB    1.515GB       33.09kB       1
<none>                                  <none>                   2b9f60b3de29   2 days ago      1.69GB    1.684GB       10.33MB       0
codex-phase52-migrate                   latest                   d6f019124fa1   2 days ago      1.85GB    1.689GB       159.4MB       1
<none>                                  <none>                   0c157205626c   2 days ago      1.79GB    349.5MB       1.436GB       0
<none>                                  <none>                   dd1b6de43884   2 days ago      1.51GB    1.515GB       33.03kB       0
<none>                                  <none>                   ee92de4dfc24   2 days ago      1.85GB    1.689GB       159.4MB       0
<none>                                  <none>                   93ea191d87f0   2 days ago      1.79GB    349.5MB       1.436GB       0
<none>                                  <none>                   4ef15bdb7f90   2 days ago      2GB       349.5MB       1.646GB       0
<none>                                  <none>                   d4440968a350   2 days ago      1.85GB    1.684GB       165MB         0
<none>                                  <none>                   4dd3acc031f2   2 days ago      2.23GB    363.4MB       1.864GB       0
<none>                                  <none>                   3c1412b80e51   2 days ago      3.32GB    349.5MB       2.966GB       1
<none>                                  <none>                   007624eefe9c   2 days ago      1.85GB    363.4MB       1.485GB       0
<none>                                  <none>                   b6f56731183d   2 days ago      2.23GB    363.4MB       1.864GB       0
<none>                                  <none>                   a5696f1cdb6b   2 days ago      1.68GB    349.5MB       1.333GB       1
<none>                                  <none>                   6ed24654fead   2 days ago      2.23GB    349.5MB       1.878GB       0
node                                    24-bookworm-slim         115c0283a426   8 days ago      352MB     349.5MB       2.61MB        0
postgres                                17                       97fb53376be3   3 weeks ago     696MB     0B            696.3MB       3
public.ecr.aws/supabase/storage-api     v1.84.19                 a0420573837e   8 weeks ago     1.39GB    2B            1.388GB       0
public.ecr.aws/supabase/realtime        v2.147.1                 b7b0ef84b69d   8 weeks ago     584MB     32B           583.5MB       0
public.ecr.aws/supabase/edge-runtime    v1.77.8                  178c041398a3   8 weeks ago     1.07GB    2B            1.067GB       0
public.ecr.aws/supabase/postgres        17.11.0.006              c141fd17ac6a   8 weeks ago     1.75GB    13.5MB        1.735GB       0
public.ecr.aws/supabase/studio          2026.10.19-sha-b375769   7ffd263c9e13   2 months ago    1.75GB    345.9MB       1.409GB       0
boothlane-visual-reel                   local                    33c2b2748714   2 months ago    3.26GB    3.201GB       54.99MB       0
<none>                                  <none>                   06ffcfaeb24f   2 months ago    4.49GB    3.201GB       1.287GB       0
<none>                                  <none>                   f5946a636f4b   2 months ago    1.02GB    135.9MB       881.5MB       5
public.ecr.aws/supabase/postgres-meta   v0.100.0                 145325b7e39f   2 months ago    587MB     345.9MB       241.3MB       0
public.ecr.aws/supabase/postgres        17.11.0.003              7374d196da7e   2 months ago    1.75GB    13.5MB        1.736GB       0
public.ecr.aws/supabase/mailpit         v1.31.3                  ed9b00c609e7   2 months ago    49.2MB    13.5MB        35.71MB       0
public.ecr.aws/supabase/logflare        1.50.15                  a82f96c8845c   2 months ago    933MB     34B           933MB         0
postgres                                16-alpine                721873c34ceb   3 months ago    411MB     13.5MB        397.8MB       0
public.ecr.aws/supabase/gotrue          v2.197.0                 1736a63078f5   3 months ago    89.3MB    13.49MB       75.84MB       0
public.ecr.aws/supabase/vector          0.58.0-alpine            5dcf67db0ee3   3 months ago    211MB     13.49MB       197.9MB       0
public.ecr.aws/supabase/postgrest       v16.5                    1347d7552b88   4 months ago    41MB      0B            40.99MB       0
node                                    22.14.0-bookworm         e5ddf893cc6a   22 months ago   1.61GB    1.598GB       15.84MB       0
public.ecr.aws/supabase/kong            2.8.1                    1b53405d8680   4 years ago     212MB     0B            212.3MB       0
```

## `docker images` (tagged)

```text
REPOSITORY:TAG                                          IMAGE ID       SIZE      CREATED
whatsapp-ai-web:phase654-test                           2a6078159473   1.86GB    10 hours ago
wa-phase632-app:latest                                  cd4487ac2a24   1.83GB    21 hours ago
wa-phase632-worker:latest                               797d75730238   1.52GB    21 hours ago
wa-phase632-migrate:latest                              32403ed0723c   1.89GB    34 hours ago
wa-phase63a-qa-app:latest                               6b246e2bd264   1.83GB    40 hours ago
wa-phase63a-qa-worker:latest                            f0bc0fa90e39   1.52GB    40 hours ago
wa-phase63a-qa-migrate:latest                           8ccd16505d9c   1.88GB    40 hours ago
wa-phase62-qa-app:latest                                3bfb8d0af78f   1.82GB    42 hours ago
wa-phase62-qa-worker:latest                             52a384b25bcd   1.52GB    42 hours ago
wa-phase62-qa-migrate:latest                           b451188f575f   1.88GB    42 hours ago
whatsapp-ai-phase61-web:latest                          9ba58aa3574b   1.82GB    42 hours ago
whatsapp-ai-phase61-worker:latest                       e971a24d3aca   1.52GB    42 hours ago
phase53bvalidation-migrate:latest                       30b3105df7b2   1.85GB    45 hours ago
phase53bvalidation-app:latest                           b69a0262c8ae   1.79GB    45 hours ago
whatsapp-ai-receptionist-app:latest                     b95f0889568f   1.79GB    45 hours ago
phase53bvalidation-worker:latest                        a03e9d26b81a   1.51GB    45 hours ago
whatsapp-ai-receptionist-worker:latest                  a03e9d26b81a   1.51GB    45 hours ago
codex-phase52-app:latest                                0efbd4a2264a   1.79GB    2 days ago
codex-phase52-worker:latest                             97548de80b26   1.51GB    2 days ago
codex-phase52-migrate:latest                            d6f019124fa1   1.85GB    2 days ago
node:24-bookworm-slim                                   115c0283a426   352MB     8 days ago
postgres:17                                             97fb53376be3   696MB     3 weeks ago
public.ecr.aws/supabase/storage-api:v1.84.19            a0420573837e   1.39GB    8 weeks ago
public.ecr.aws/supabase/realtime:v2.147.1               b7b0ef84b69d   584MB     8 weeks ago
public.ecr.aws/supabase/edge-runtime:v1.77.8            178c041398a3   1.07GB    8 weeks ago
public.ecr.aws/supabase/postgres:17.11.0.006            c141fd17ac6a   1.75GB    8 weeks ago
public.ecr.aws/supabase/studio:2026.10.19-sha-b375769   7ffd263c9e13   1.75GB    2 months ago
boothlane-visual-reel:local                             33c2b2748714   3.26GB    2 months ago
ghcr.io/omnirush-ai/box-base:<none>                     f5946a636f4b   1.02GB    2 months ago
public.ecr.aws/supabase/postgres-meta:v0.100.0          145325b7e39f   587MB     2 months ago
public.ecr.aws/supabase/postgres:17.11.0.003            7374d196da7e   1.75GB    2 months ago
public.ecr.aws/supabase/mailpit:v1.31.3                 ed9b00c609e7   49.2MB    2 months ago
public.ecr.aws/supabase/logflare:1.50.15                a82f96c8845c   933MB     2 months ago
postgres:16-alpine                                      721873c34ceb   411MB     3 months ago
public.ecr.aws/supabase/gotrue:v2.197.0                 1736a63078f5   89.3MB    3 months ago
public.ecr.aws/supabase/vector:0.58.0-alpine            5dcf67db0ee3   211MB     3 months ago
public.ecr.aws/supabase/postgrest:v16.5                 1347d7552b88   41MB      4 months ago
node:22.14.0-bookworm                                   e5ddf893cc6a   1.61GB    22 months ago
public.ecr.aws/supabase/kong:2.8.1                      1b53405d8680   212MB     4 years ago
```

## `docker ps -a`

```text
NAMES                       IMAGE                   STATUS                      SIZE
wa-phase632-migrate-1       wa-phase632-migrate     Exited (0) 33 hours ago     3.9MB (virtual 1.47GB)
nervous_gates               180fc72b0e48            Exited (1) 37 hours ago     103MB (virtual 1.46GB)
wa-phase632-postgres-1      postgres:17             Up 36 hours (unhealthy)     32.8kB (virtual 524MB)
beautiful_lehmann           adcd41366893            Exited (1) 40 hours ago     104MB (virtual 1.46GB)
wa-phase62-qa-worker-1      wa-phase62-qa-worker    Exited (0) 42 hours ago     594kB (virtual 1.21GB)
wa-phase62-qa-app-1         wa-phase62-qa-app       Exited (143) 42 hours ago   4.1kB (virtual 1.38GB)
wa-phase62-qa-migrate-1     wa-phase62-qa-migrate   Exited (0) 42 hours ago     3.17MB (virtual 1.46GB)
wa-phase62-qa-postgres-1    postgres:17             Exited (0) 42 hours ago     28.7kB (virtual 524MB)
codex-phase52-app-1         codex-phase52-app       Exited (143) 2 days ago     4.1kB (virtual 1.35GB)
codex-phase52-worker-1      codex-phase52-worker    Exited (0) 2 days ago       373kB (virtual 1.2GB)
codex-phase52-postgres-1    postgres:17             Exited (0) 2 days ago       28.7kB (virtual 524MB)
codex-phase52-migrate-1     codex-phase52-migrate   Exited (0) 2 days ago       2.09MB (virtual 1.44GB)
unruffled_sanderson         3c1412b80e51            Created                     4.1kB (virtual 2.58GB)
laughing_moore              a5696f1cdb6b            Exited (0) 2 days ago       4.12MB (virtual 1.34GB)
omnirush-box-4168a9b09d9a   f5946a636f4b            Exited (255) 7 weeks ago    3.62MB (virtual 770MB)
omnirush-box-764ade57fc79   f5946a636f4b            Exited (255) 8 weeks ago    3.62MB (virtual 770MB)
omnirush-box-19604f62be88   f5946a636f4b            Exited (255) 8 weeks ago    544MB (virtual 1.31GB)
omnirush-box-de4923de1715   f5946a636f4b            Exited (255) 8 weeks ago    414MB (virtual 1.18GB)
omnirush-box-3bb9b7a03e9f   f5946a636f4b            Exited (255) 2 days ago     2.81GB (virtual 3.58GB)
```

## `docker volume ls`

```text
04d6bdb57521992e1e8f6f0649dd1b0ce7043f58e889c40e3a49c5396e4f3c64
265c1d21ce91e05482c9da09ae55128217d8f46668182b99206f9dbbe0f96f6f
593c992456ea96d6b34d6a95fb265ff76ebdcae4c5c821b5d0ef4bcca5ecb31b
29767b2cbb7f0e797dede1f71b2719c7e04b3dbfb03099b05e8101fa7a8b1618
codex-phase52_postgres-data
d7a4fa4cb5143088b72811ef56a91f62f81809d3551ddd4a2b1c71ffbf6160eb
effcc01edbc3f4ab1a95f1bcca1c88ecf39721ed631f6f39796eb172213e0649
fd9305a805eecffa63fdfd554426f96f571f478b3540dd6e549e8af31584277d
supabase_db_open-autodm-compat-lab
supabase_db_open-autodm-migration-lab
supabase_db_open-autodm-restore-lab
supabase_db_open-autodm-restore-lab-final
supabase_db_openautodm-restore-rehearsal
supabase_edge_runtime_openautodm-restore-rehearsal
supabase_storage_open-autodm-compat-lab
supabase_storage_open-autodm-migration-lab
supabase_storage_open-autodm-restore-lab
supabase_storage_open-autodm-restore-lab-final
supabase_storage_openautodm-restore-rehearsal
wa-phase62-qa_postgres-data
wa-phase63a-qa_postgres-data
wa-phase632_postgres-data
```
