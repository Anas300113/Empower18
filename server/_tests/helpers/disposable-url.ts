export function disposableUrl(value: string | undefined) {
  if (!value)
    throw new Error(
      "Set TEST_DATABASE_URL to the local empower18_test database"
    );
  const target = new URL(value);
  if (
    !["postgresql:", "postgres:"].includes(target.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) ||
    target.pathname !== "/empower18_test" ||
    target.search ||
    target.hash
  ) {
    throw new Error(
      "Tests require a dedicated loopback empower18_test database without URL options"
    );
  }
  return value;
}
