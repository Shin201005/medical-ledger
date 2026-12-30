const normalizedName = (value) =>
  typeof value === "string"
    ? value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/đ/gi, "d")
        .toUpperCase()
        .replace(/[^A-Z ]/g, " ")
        .trim()
        .replace(/\s+/g, " ")
    : "";

export function decideIdentity(output, profile, user, autoApprove = false) {
  const registered =
    typeof profile?.insuranceId === "string" && profile.insuranceId.length > 0;
  const readable =
    typeof output.identity_code === "string" &&
    /^(?:[A-Z]{2}\d{13}|\d{12}|\d{10})$/.test(output.identity_code);
  const identityMatch =
    registered && readable
      ? output.identity_code === profile.insuranceId
      : null;
  const nameMatch = output.full_name
    ? normalizedName(output.full_name) === normalizedName(user.name)
    : null;
  const birthDateMatch =
    profile?.birthDate && output.birth_date
      ? profile.birthDate === output.birth_date
      : null;
  const faceDistance =
    typeof output.face_distance === "number" &&
    Number.isFinite(output.face_distance)
      ? output.face_distance
      : null;
  const faceMatch =
    output.face_match === true &&
    faceDistance !== null &&
    faceDistance >= 0 &&
    faceDistance < 0.55;
  const eligible =
    identityMatch && (faceMatch || output.status === "MANUAL_REVIEW_NEEDED");
  // Tự động duyệt là tùy chọn bật thêm và yêu cầu toàn bộ trường định danh đã đăng ký phải khớp.
  const approved =
    autoApprove &&
    output.card_face_enhanced !== true &&
    output.status !== "MANUAL_REVIEW_NEEDED" &&
    identityMatch &&
    faceMatch &&
    nameMatch === true &&
    birthDateMatch === true;
  return {
    status: approved ? "APPROVED" : eligible ? "REVIEW_REQUIRED" : "REJECTED",
    result: {
      reason: !registered
        ? "IDENTITY_PROFILE_MISSING"
        : !readable
          ? "IDENTITY_UNREADABLE"
          : !identityMatch
            ? "IDENTITY_NOT_MATCHED"
            : approved
              ? "IDENTITY_VERIFIED"
              : output.reason || "REVIEW_REQUIRED",
      faceDistance,
      identityMatch,
      nameMatch,
      birthDateMatch,
    },
  };
}
