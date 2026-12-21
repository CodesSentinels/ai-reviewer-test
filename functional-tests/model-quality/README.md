# rc.4 model-quality probe

The fixture reviews a synthetic hard-coded API credential and a repeated linear catalog lookup. The checked-in workflow runs the relay tests and the rehearsal with a simulated provider. The rehearsal processes both review requests through the same relay as OpenAI mode.

To rehearse using a local copy of the reviewer at the workflow's pinned commit, run:

```sh
node --test functional-tests/model-quality/responses-relay.test.mjs
node functional-tests/model-quality/github-quality.mjs /path/to/fixed-reviewer --rehearse
```

The reviewer subprocess communicates with a loopback fixture. The relay verifies each full request against the checked-in prompt manifest before forwarding only its input and instructions to the pinned provider model. Each file gets at most one provider attempt. Summary and triage responses are simulated. A run has a maximum of two provider requests and eight total review fixture requests.

OpenAI mode is an explicit invocation of the same script with `--openai` and a dedicated `RC4_QUALITY_OPENAI_API_KEY` supplied to the launcher. The checked-in workflow runs in rehearsal mode with a synthetic key. To regenerate the manifest, run the script at the workflow's pinned commit with `--print-manifest` and verify both file entries before replacing `prompt-manifest.json`.
