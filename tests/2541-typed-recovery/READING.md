# One offline synthetic turn for #2541

Static recovery source only. Do not run, merge, install or reuse as a worker.
The reviewed draft remains at parent 5aa20863cf8b45bcb8734c598bee6527df66c083.
The files preserve the temporary adapter as text. Machine paths in run.py and
contract-test.mjs are placeholders. The patch records the peer lifecycle added
to the parent's tests/worker-guest-entry.mjs inside the disposable Linux guest.
No event payload, log, guest state, credential or project data is included.

## Change and evidence

The previous reader tried to read message content from a developer tool
declaration. For the pinned client's Responses Lite format, that item contains
tools and has no message content. The in-memory check reproduced the exception.
The corrected peer required typed message content for the entry, instruction and
full startup advice at the expected roles, and independently matched advertised
tool names, namespaces and types. Misplaced or missing context, altered catalog
and mismatched replies were rejected. One changed integrated attempt followed.

The earlier 57d16e29 control already exercised four guarded calls, two shell
checks and publication against a synthetic origin. Here the guest also required
the empty read-only helper mount, both snapshot options off, verified synthetic
identity, two rejected dispatcher probes and five matching direct controls.
The guest journal covered the direct controls and actual thread hooks.

The new project and empty ephemeral thread were checked before delivery.
The typed peer verified the first request and subsequent linked replies. One
file read and replacement, a check against main, one stand-in POST, one guarded
commit and local push and another check against worker completed. Both shell
checks exited zero and matched the two expected refs and edited program.
Both found the project read-only and excluded the private socket, files and
directory contents with separate PID, mount and network namespaces. The native
reader accepted hook counts 1, 0, 2, 1, 1. The controller separately guarded
the edit and stop. It revoked access, rejected a later file request, verified
the completed turn and journal, and confirmed termination.

Primary exit 0, one adopted exit 0, wrapper exit 0. The independent post-exit
read verified clean status, exact refs, unchanged main, one child commit with
the one expected file change, strict fsck, and one exact POST and issue apart
from timestamps. The disposable checkout was removed after verification.

## Limits

This was a fixed sequence through functions.exec. The other advertised tools
(wait, request_user_input, request_user_input_async, send_message_to_user_async
and clock.sleep) were unused. No native edit, arbitrary command, parallel or
background work, or approval was exercised. The adapter requires exact action
order and successful replies. The native reader also requires one uninterrupted
hook and foreground command sequence per command, a successful exit, both
Stops, idle before completion, and a final summary with advancing usage.
A legitimate different trace can stop the reader. The peer supplied synthetic
usage. This gives no live spending guarantee, account or model qualification,
staged result or trial credit. No change to the live hold.

## SHA-256 of the actual inputs

Both executables matched their pins before and after. Local source hashes
below precede redaction and removal of trailing spaces in these text copies.

| Input | SHA-256 |
| --- | --- |
| Linux Codex 0.172.0-alpha.2 | b8c20a7af7f4608bd02dea61981fa42de10e49101ae19bfa9bff1ed6bc400ec0 |
| Code mode companion | 9e405bebceecda7cbcdebd5aa42e32528216344eb5cf1dca32adcafba0d64930 |
| run.py | d2fe48f8aeb7b82bcfcd9d26573f1f59a22dc260ede368ac372b375c03298b0f |
| run.mjs | db95b0b527b499f95f380ba551923ca397480b359b50f16cccb01f004c06a427 |
| entry.mjs | ae68d1d0ca92bdd5129a9f5875fefca9e6154413e78a51cdffdb64006dffb1b7 |
| peer.mjs | 83216d2048ec90cadc69d09a74829f7f3a879d69c1b637ee11ab1d81602b629b |
| contract-test.mjs | b2812a8e83a285e9b1802a60c47024ab487fd6369c4daf8bfc4ce15ec2fc283d |
| check.mjs | 5328c3526af0117abd1c510d309dcdaceabd3a5c464579d85fd742cd2900ed2b |
