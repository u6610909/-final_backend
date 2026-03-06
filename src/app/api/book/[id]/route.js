import corsHeaders from "@/lib/cors";
import { getClientPromise } from "@/lib/mongodb";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";

const JWT_SECRET = process.env.JWT_SECRET || "myjwtsecret";

function getUserFromRequest(req) {
  const token = req.cookies.get("token")?.value;
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return null;
  }
}

export async function OPTIONS(req) {
  return new Response(null, { status: 200, headers: corsHeaders });
}

export async function GET(req, { params }) {
  try {
    const user = getUserFromRequest(req);
    if (!user) return NextResponse.json({ message: "Unauthorized" }, { status: 401, headers: corsHeaders });

    const { id } = await params;
    const client = await getClientPromise();
    const db = client.db("library");

    const book = await db.collection("books").findOne({ _id: new ObjectId(id) });
    if (!book) return NextResponse.json({ message: "Not Found" }, { status: 404, headers: corsHeaders });

    return NextResponse.json(book, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500, headers: corsHeaders });
  }
}

export async function PATCH(req, { params }) {
  try {
    const user = getUserFromRequest(req);
    if (!user || user.role !== "ADMIN") return NextResponse.json({ message: "Forbidden" }, { status: 403, headers: corsHeaders });

    const { id } = await params;
    const body = await req.json();
    
    // FIX: Remove _id to prevent "immutable field" error
    const { _id, ...updateData } = body;

    const client = await getClientPromise();
    const db = client.db("library");

    const result = await db.collection("books").findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateData },
      { returnDocument: "after" }
    );

    return NextResponse.json(result, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500, headers: corsHeaders });
  }
}

export async function DELETE(req, { params }) {
  try {
    const user = getUserFromRequest(req);
    if (!user || user.role !== "ADMIN") return NextResponse.json({ message: "Forbidden" }, { status: 403, headers: corsHeaders });

    const { id } = await params;
    const client = await getClientPromise();
    const db = client.db("library");

    // Soft delete enforcement
    await db.collection("books").updateOne(
      { _id: new ObjectId(id) },
      { $set: { status: "DELETED" } }
    );

    return NextResponse.json({ message: "Soft deleted" }, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500, headers: corsHeaders });
  }
}