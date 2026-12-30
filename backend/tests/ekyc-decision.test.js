import test from "node:test";
import assert from "node:assert/strict";
import { decideIdentity } from "../src/modules/ekyc/decision.js";
const profile = { insuranceId: "0000000001", birthDate: "2001-03-02" };
const user = { name: "Nguyễn Văn An" };
const output = {
  identity_code: "0000000001",
  full_name: "NGUYEN VAN AN",
  birth_date: "2001-03-02",
  face_match: true,
  face_distance: 0.3,
};
test("automatic identity approval is opt-in and requires all matching fields", () => {
  assert.equal(decideIdentity(output, profile, user).status, "REVIEW_REQUIRED");
  assert.equal(decideIdentity(output, profile, user, true).status, "APPROVED");
  for (const change of [
    { full_name: null },
    { birth_date: null },
    { full_name: "Another Person" },
    { face_distance: null },
    { face_distance: 0.55 },
    { face_distance: -1 },
  ])
    assert.notEqual(
      decideIdentity({ ...output, ...change }, profile, user, true).status,
      "APPROVED",
    );
  assert.equal(
    decideIdentity(
      { ...output, identity_code: "0000000002" },
      profile,
      user,
      true,
    ).status,
    "REJECTED",
  );
  assert.equal(
    JSON.stringify(decideIdentity(output, profile, user, true)).includes(
      "0000000001",
    ),
    false,
  );
});

test("unreadable identity differs from mismatch and never auto-approves", () => {
  for (const identity_code of [
    null,
    undefined,
    "",
    "DN 4 01 012 345 6789",
    "010123456789012345",
  ]) {
    const result = decideIdentity(
      { ...output, identity_code },
      profile,
      user,
      true,
    );
    assert.equal(result.status, "REJECTED");
    assert.equal(result.result.reason, "IDENTITY_UNREADABLE");
    assert.equal(result.result.identityMatch, null);
  }
  const missing = decideIdentity(output, {}, user, true);
  assert.equal(missing.result.reason, "IDENTITY_PROFILE_MISSING");
  assert.equal(missing.status, "REJECTED");
  const mismatch = decideIdentity(
    { ...output, identity_code: "0000000002" },
    profile,
    user,
    true,
  );
  assert.equal(mismatch.result.reason, "IDENTITY_NOT_MATCHED");
  assert.equal(mismatch.result.identityMatch, false);
});

test("card-only eKYC without selfie routes matching identity to manual review and never auto-approves", () => {
  const noSelfie = {
    identity_code: "0000000001",
    full_name: "NGUYEN VAN AN",
    birth_date: "2001-03-02",
    face_match: null,
    face_distance: null,
    reason: "SELFIE_NOT_PROVIDED",
    status: "MANUAL_REVIEW_NEEDED",
  };
  const result = decideIdentity(noSelfie, profile, user, true);
  assert.equal(result.status, "REVIEW_REQUIRED");
  assert.equal(result.result.reason, "SELFIE_NOT_PROVIDED");
  assert.equal(result.result.identityMatch, true);
  assert.equal(result.result.faceDistance, null);
  assert.equal(
    decideIdentity({ ...noSelfie, identity_code: "0000000002" }, profile, user, true).status,
    "REJECTED",
  );
});
