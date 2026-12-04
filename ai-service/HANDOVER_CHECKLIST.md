# Handover checklist

## Validated on 2026-12-04 (Docker Engine 28.5.1, Compose 2.40.2, arm64 Mac, CPU only)

- [x] Image builds from pinned, hashed dependencies (162 MB), runs as a non-root user, read-only
- [x] Provision command runs; with the model already in the volume nothing was re-downloaded
- [x] Containers start; `/health` 200; `/ready` 503 until the model is loaded, then 200
- [x] Real generations in French for six characters with real retrieved passages
- [x] History and follow-ups from the client example; characters keep their own voice
- [x] Separate container reaches `http://ai-service:8000` by name; no port published
- [x] With internal networks only: no internet, answers still generated, Ollama not reachable
      from the backend network
- [x] Restart and `down` / `up`: model kept in its volume, no download
- [x] Unknown character 404, invalid request 422, runtime stopped 503 and recovery without
      restarting the service, queue full 503 `busy`, model not provisioned 503
- [x] Hybrid mode with Groq unreachable answered locally; cloud mode without a key refuses to start
- [x] Caller disconnecting is detected and the model server cancels the task
- [x] Unit tests (249 at the last full run, no model needed)

## Not verified

- [ ] A first model download into an empty volume (only the up-to-date case was run)
- [ ] Graceful shutdown with a request in progress
- [ ] How quickly the CPU frees up after a cancelled request
- [ ] An amd64 server, a GPU, or any machine other than this Mac
- [ ] The air-gapped `docker save` / `tar` transfer commands in the README
- [ ] Groq with a real key and the game's characters

## What the backend developer must do

- [ ] Include `docker-compose.yml` and join the `museum-backend` network
- [ ] Do retrieval, with `max_year_end` filters as described in the README; date every passage
- [ ] Search follow-up questions together with the previous question
- [ ] Keep one history per player and character
- [ ] Set a client timeout and show a backup line on 502/503/504
- [ ] Size the machine: 5 GB for Ollama; 8 cores recommended
- [ ] Tell players the characters are AI-generated

## Remaining limitations

See "Performance and limitations" in [README.md](README.md) and
[OPTIMIZATION_PLAN.md](OPTIMIZATION_PLAN.md).

## Before sharing a copy of the folder

`.env` holds secrets and is excluded from Git and from the image. If you copy the folder by hand,
delete `.env`, `.venv*` and `pipeline/build/` from the copy.
