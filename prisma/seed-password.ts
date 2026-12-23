/** Password given to seeded accounts. Call before modifying any data. */
export function getSeedPassword(): string {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error("Set SEED_PASSWORD (at least 8 characters) in .env before seeding.");
  }
  return password;
}
