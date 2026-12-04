import { execSync } from "node:child_process";

function run(command) {
  execSync(command, { stdio: "inherit" });
}

run("prisma generate");

if (process.env.VERCEL === "1") {
  if (!process.env.DATABASE_URL) {
    console.warn("[build] Skipping prisma db push: DATABASE_URL is not set.");
  } else {
    console.log("[build] Syncing database schema on Vercel (prisma db push)...");
    run("prisma db push --skip-generate");
  }
}

run("next build");
