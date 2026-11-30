const DEFAULT_PORT = 3000;

function requireEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Required environment variable is missing: ${name}`);
  }

  return value;
}

export function loadEnvironment() {
  const portValue = process.env.PORT?.trim();
  const port = portValue ? Number(portValue) : DEFAULT_PORT;

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  return {
    databaseUrl: requireEnvironmentVariable('DATABASE_URL'),
    jwtSecret: requireEnvironmentVariable('JWT_SECRET'),
    frontendOrigin: process.env.FRONTEND_ORIGIN?.trim() || 'http://localhost:5173',
    port,
  };
}
