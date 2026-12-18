# Pulse frontend readiness trial · 18 December 2026

Save [pulse.html](pulse.html) and open it in an approved browser. Start Practice, find the gold disc in the canvas, select its lane and wait for the result. Try the 700 ms Sprint and leave one round without input as a control. The target changes between consecutive rounds. The log measures from the game's start to its last accepted input, combining observation and action delays. Camera, model and input-device latency were unmeasured individually.

## What the trial observed

- **Screen-guided agent.** Browser Use exposed the buttons and a generic canvas description. The agent chose the lane by looking at screenshots. Both 18 s Practice catches were **Centre**, at 6,565 and 7,015 ms, with a 700 ms no-input miss on Right in between. The repeated Centre left open whether the agent could adapt to a changed lane. A separate offline headless session caught Centre at 5,549 ms and missed Sprint. In a follow-up within one running headless session, the agent caught Centre at 6,014 ms and then read the changed cue and caught Left at 5,972 ms. The first restart attempt had no effect because the driver's wait had returned on lane selection. The agent confirmed the result and restarted. The archived driver now waits for `Caught!` or `Missed`. A fixed-input smoke test exercised both outcomes.
- **Fixed Playwright inputs.** A separate run used predetermined Left and Centre guesses. The 322 ms input missed and the 115 ms input hit. Its silent trace predates the wait correction and recorded four button inputs and 91 screen samples.
- **Scripted pixel controller.** A no-input Sprint missed on Right. The script then sampled three known pixel columns in a fixed viewport for the gold disc and caught Left, Centre and Left at 137, 108 and 85 ms. These timings apply to a controller tailored to this canvas. Model control inside the 700 ms deadline remains unproven.

[Original trial observations](https://github.com/HaakTuah/agent-core/issues/2649#issuecomment-7829428583) · [Changed-lane follow-up](https://github.com/HaakTuah/agent-core/pull/2971#issuecomment-7829558118) · [Centre correction and adoption](https://github.com/HaakTuah/agent-core/issues/2649#issuecomment-7829785311) · [Adopted guidance at `866c64488053f86337f96e3645752512f81fed1f`](https://github.com/HaakTuah/agent-core/blob/866c64488053f86337f96e3645752512f81fed1f/kinds/screens.md#L107)

## Original recording

[canvas.webm](canvas.webm) is the original 99,957-byte capture. Browser MediaRecorder took only the 620 × 196 synthetic game canvas and a copy of its oscillator audio bus. The four cue groups start near 0.737, 1.835, 3.105 and 4.345 s. The source generates a 220 Hz miss tone and 880 Hz catch tones. Use packet timestamps for the gaps between cues. Live microphone and speaker behavior and live hearing by the agent remain untested.

SHA-256 `4dc6937fa1a160bc1cbdc4cc7738b4f4b1d5e2a34e8b4e207e2d9da4a4b5b940`

The example and capture are core-owned and use no third-party media or project data. This record stays in the core under the existing reports policy. [Licence and redistribution](../../setup/reference-project.md#licence)

The separately retained original `pulse-readiness.zip` has SHA-256 `69471c96f97649ff81825c232071ac9aa3c183913f30f7c7242d1d4d04adbda8`. Its `trace.zip` has SHA-256 `0fc9f58927a414f66f7e4af2b894debbe72f47c7c1cc249f90852d16447a591a`. The trace and screenshots are auxiliary evidence. For reproduction, use the files in this directory and the existing setup described below.

## Optional historical reproduction

With an existing setup like the original (Linux `/usr/bin/chromium`, Chromium 156, Python Playwright 1.62.0 and Pillow for the pixel controller), copy `pulse.html` and the archived source you want into a separate working directory. Remove the `.txt` extension there. Both scripts open sandboxed, offline contexts. Keep the generated files in that working directory to preserve the originals.

- [run.py.txt](run.py.txt) contains the interactive driver. Run `python3 run.py` and send `Practice` or `Sprint` on its own line. Inspect the updated `shot.png`, send `Left`, `Centre` or `Right`, then send `finish` to wait for the outcome. Send `end` to exit. `python3 run.py trace` uses fixed guesses and writes `shot.png` and `trace.zip`.
- [feedback.py.txt](feedback.py.txt) contains the pixel controller and recorder. `python3 feedback.py` runs the no-input control and three pixel-guided rounds and writes a new `canvas.webm` when MediaRecorder supports VP8 and Opus.
