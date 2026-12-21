// The rollback artifact only exercises the historical UI in the isolated development test suite.
export const passwordRecoveryEnabled = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_PASSWORD_RECOVERY_ENABLED === "true";
