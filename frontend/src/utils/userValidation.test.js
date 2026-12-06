import {
  getNotificationSeverity,
  validateCurrentPassword,
  validateEmail,
  validateName,
  validatePassword,
} from "./userValidation";

describe("user validation helpers", () => {
  test.each(["Mary Jane", "Anne-Marie", "O'Connor", "O’Connor", "José", "Jose\u0301 Álvarez"])(
    "accepts valid name %s",
    (name) => expect(validateName(name)).toBeNull()
  );

  test.each([
    ["", "Name is required."],
    ["   ", "Name is required."],
    [" Mary", "Name cannot start or end with whitespace."],
    ["Mary ", "Name cannot start or end with whitespace."],
    ["Mary Jane2", "Name may contain Unicode letters, spaces, apostrophes, and hyphens only."],
    ["Mary_Jane", "Name may contain Unicode letters, spaces, apostrophes, and hyphens only."],
  ])("rejects invalid name %j", (name, expected) => {
    expect(validateName(name)).toBe(expected);
  });

  test.each(["person@example.com", "first.last+tag@sub.example.co", "User@Example.COM"])(
    "accepts conventional email %s",
    (email) => expect(validateEmail(email)).toBeNull()
  );

  test.each([
    [" person@example.com", "Email cannot contain whitespace."],
    ["person@example.com ", "Email cannot contain whitespace."],
    ["person @example.com", "Email cannot contain whitespace."],
    ["person@example", "Enter a valid email address."],
    ["person@@example.com", "Enter a valid email address."],
    ["first..last@example.com", "Enter a valid email address."],
    ["person@-example.com", "Enter a valid email address."],
  ])("rejects invalid email %j", (email, expected) => {
    expect(validateEmail(email)).toBe(expected);
  });

  test("accepts a password meeting all rules and reports each failed rule", () => {
    expect(validatePassword("Abcdef1!")).toBeNull();
    expect(validatePassword("Aa1!")).toBe("Password must be at least 8 characters long.");
    expect(validatePassword("abcdefg1!")).toBe("Password must include at least one uppercase letter.");
    expect(validatePassword("ABCDEFG1!")).toBe("Password must include at least one lowercase letter.");
    expect(validatePassword("Abcdefg!")).toBe("Password must include at least one number.");
    expect(validatePassword("Abcdefg1")).toBe("Password must include at least one symbol.");
    expect(validatePassword("Abc def1!")).toBe("Password cannot contain whitespace.");
  });

  test("keeps current-password validation limited to presence and maps validation responses to warning", () => {
    expect(validateCurrentPassword("")).toBe("Current password is required.");
    expect(validateCurrentPassword("legacy-current-value")).toBeNull();
    expect(getNotificationSeverity({ success: false, code: "VALIDATION_ERROR" })).toBe("warning");
    expect(getNotificationSeverity({ success: false })).toBe("error");
    expect(getNotificationSeverity({ success: true })).toBe("success");
  });
});
