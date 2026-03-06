import { ensureIndexes } from "@/lib/ensureIndexes";
import { getClientPromise } from "@/lib/mongodb";
import bcrypt from "bcrypt";
import { NextResponse } from "next/server";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const challenge = searchParams.get("pass") ?? false;
  const pass = process.env.ADMIN_SETUP_PASS;

  if (!challenge || challenge != pass) {
    return NextResponse.json({ message: "Admin password incorrect" }, { status: 400 });
  }

  try {
    const client = await getClientPromise();
    const db = client.db("library");

    // 1. Create Indexes
    await ensureIndexes();

    // 2. Clear existing users to avoid duplicates
    await db.collection("users").deleteMany({});

    // 3. Create Admin and Normal User with hashed passwords
    const adminPassword = await bcrypt.hash("admin123", 10);
    const userPassword = await bcrypt.hash("user123", 10);

    const testUsers = [
      {
        email: "admin@test.com",
        password: adminPassword,
        username: "AdminItim",
        role: "ADMIN" // Exam Requirement: Needs Admin role
      },
      {
        email: "user@test.com",
        password: userPassword,
        username: "UserItim",
        role: "USER"
      }
    ];

    await db.collection("users").insertMany(testUsers);

    return NextResponse.json({ 
      message: "Database Seeded Successfully", 
      usersCreated: ["admin@test.com", "user@test.com"] 
    });

  } catch (error) {
    return NextResponse.json({ message: "Seeding failed", error: error.message }, { status: 500 });
  }
}