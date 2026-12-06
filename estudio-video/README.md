# AI Video Production Studio — Centro Médico Los Andes

Starter project for a modular audiovisual production studio coordinated by Claude Code.

## What works in this repository

- A structured project brief (`projects/demo/project.json`).
- A Remotion composition that renders a real MP4 from a scene manifest.
- FFmpeg post-processing hooks (optional, if FFmpeg is installed).
- Asset validation and deterministic render orchestration.
- Provider interfaces for AI video, voice and avatar services. Providers are deliberately **not** hard-coded to a vendor; connect credentials only after selecting a provider.
- Ten Claude Code Skills with workflow instructions and quality gates.
- Automated tests for manifest validation and render planning.

## Requirements

- Node.js 20+
- npm
- FFmpeg (optional for the basic Remotion render; required for post-processing)
- A Remotion-compatible browser environment (Remotion installs/configures its rendering dependencies)
- Optional API credentials for third-party generation services

## Quick start

```bash
npm install
cp .env.example .env
npm test
npm run validate -- projects/demo/project.json
npm run render -- projects/demo/project.json
```

The rendered file is written to `output/demo.mp4`.

The demo intentionally uses generated typography and shapes, not fabricated patient footage or an unconfigured AI provider. It proves the pipeline and produces a playable MP4. Replace demo scenes with licensed clinic assets or generated clips to create a finished campaign.

## Connect an AI provider

1. Choose the provider and review its current API documentation, pricing, consent requirements and commercial-use terms.
2. Add credentials to `.env`; never commit `.env`.
3. Implement the provider adapter in `src/providers/` following `provider-contract.ts`.
4. Add integration tests using mocked HTTP responses.
5. Keep provider outputs in `projects/<project-id>/assets/` and record source, license/consent and generation metadata in `asset-manifest.json`.

No API key is included. The current adapters are interfaces/stubs and will fail clearly rather than pretending to generate media.

## Brand configuration

Update `projects/demo/project.json` and `src/config/brand.ts` with the clinic's approved logo, contact details, typography and exact brand colors. Do not invent or substitute the clinic logo. The demo uses a configurable blue-and-white palette.

## Production safety

- Obtain written consent and releases for real patients, staff and identifiable voices/faces.
- Do not create a synthetic doctor or patient testimonial that could be mistaken for a real person.
- Medical content must be reviewed and approved by a qualified clinician before publication.
- Do not show identifiable patient records, screens, labels or clinical documents.
- Validate claims, prices, dates, phone numbers, opening hours and promotional conditions before rendering.
- Use only licensed music, fonts, images and video.
- Keep secrets in environment variables and restrict access to project assets.

## Project structure

```text
.claude/skills/       Claude Code production skills
projects/demo/        Editable video brief and asset manifest
src/config/           Brand and render configuration
src/core/             Manifest validation and render planning
src/providers/        AI provider contracts and adapters
src/remotion/         Video composition
src/cli/              Validate and render commands
tests/                Automated tests
output/               Rendered MP4 files (gitignored)
```

## Important distinction

Claude Code orchestrates work and edits source files. Remotion/FFmpeg render the MP4. External services generate AI video, avatar and voice assets. A successful render is not proof that external AI generation occurred; the pipeline records each stage separately.
