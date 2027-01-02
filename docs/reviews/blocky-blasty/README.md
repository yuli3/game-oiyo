# Blocky Blasty evidence

These are captures of the implemented game, not the earlier generated concept images.

- [375px play](play-375.png), [ghost duel](ghost-375.png), [320px](play-320.png), [full run recording](playthrough.webm).
- [Browser checks](browser-report.json): 22 checks, real pointer-input 60-move run, 5,460 points, API replay agrees. Ranking data is isolated test data, not a production board.
- [Gates](gates.json), [scoped SEO and unchanged-baseline provenance](scoped-seo.json), [validation limits](validation-summary.json).

Canonical operational record: company-brain `projects/game/reports/blocky-blasty-build-2026-12-31.md`.

Independent review on 2027-01-02 failed at64.95/100: [report](independent-review-2027-01-02.md), [scorecard](independent-scorecard-2027-01-02.json). The keyboard rank-access issue was fixed and [independently rechecked](keyboard-fix-recheck-2027-01-02.json). Remaining craft gaps and the stage-rule/spec conflict prevent production release. Physical iOS/Android performance and live ranking remain unverified; the existing production KV binding was observed. Recorded software Chromium rAF intervals are not device render-time measurements.

Latest CI for de2f6: all6197 tests in846files passed across four shards. [Six-language preview HTTP checks](preview-http-2027-01-02.json) returned200 with one h1 and7 alternates each. Preview has no KV binding and correctly returns503; production has its existing SHARE_KV.

Sound audit found abrupt cue edges, a quiet tap, and low-frequency failure tones. [Original measurements](sound-original-audit-2027-01-02.md) are preserved. [Narrow fix recheck](sound-fix-recheck-2027-01-02.md) passed21 offline conditions using actual game code; direct listening and physical speakers remain unobserved. [Local mobile Lighthouse diagnostic](local-lighthouse-diagnostic-2027-01-02.json) does not certify production or device performance.


## 2027-01-02 expansion follow-up

[Ten-stage expansion and round2 evidence](upgrade-2027-01-02/README.md). Independent round2 is79.25/100 (lowest40), studio24/30: release remains held. The older findings and original scores above are historical evidence, not overwritten by this follow-up.


[2027-01-03 actor frames, small-screen CTA and phone-image delivery](actor-2027-01-03/README.md) records a narrow follow-up. Full independent release verdict remains held; this follow-up does not relabel79.25 as a pass.


[Shared-link navigation and terminal clear verification](challenge-2027-01-03/README.md) preserves the reproduced defect, same-document/full-player fix and actual60-move replay.
