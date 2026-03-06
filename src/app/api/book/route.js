import corsHeaders from "@/lib/cors";
import { getClientPromise } from "@/lib/mongodb";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";

const JWT_SECRET = process.env.JWT_SECRET || "myjwtsecret";

function getUserFromRequest(req) {
  const token = req.cookies.get("token")?.value;
  if (!token) return null;
  try { return jwt.verify(token, JWT_SECRET); } catch (err) { return null; }
}

export async function OPTIONS(req) {
  return new Response(null, { status: 200, headers: corsHeaders });
}

export async function GET(req) {
  try {
    const user = getUserFromRequest(req);
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");

    const client = await getClientPromise();
    const db = client.db("library");

    // BORROWING LOGIC
    if (type === "borrow") {
      const requests = await db.collection("borrow_requests").find({}).sort({ createdAt: -1 }).toArray();
      return NextResponse.json(requests, { status: 200, headers: corsHeaders });
    }

    // BOOK LOGIC
    const query = user?.role === "ADMIN" ? {} : { status: { $ne: "DELETED" } };
    const books = await db.collection("books").find(query).toArray();
    return NextResponse.json(books, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500, headers: corsHeaders });
  }
}

export async function POST(req) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const body = await req.json();
    const client = await getClientPromise();
    const db = client.db("library");

    // SAVE REQUEST: Must have ?type=borrow in the URL
    if (type === "borrow") {
      const newReq = { 
        ...body, 
        status: "INIT", // Requirement 5 initial status
        createdAt: new Date() 
      };
      await db.collection("borrow_requests").insertOne(newReq);
      return NextResponse.json({ message: "Saved" }, { status: 201, headers: corsHeaders });
    }

    // CREATE BOOK
    await db.collection("books").insertOne({ ...body, quantity: Number(body.quantity) });
    return NextResponse.json({ message: "Book Created" }, { status: 201, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500, headers: corsHeaders });
  }
}

export async function PATCH(req) {
  try {
    const { requestId, status } = await req.json();
    const client = await getClientPromise();
    const db = client.db("library");

    const borrowRequest = await db.collection("borrow_requests").findOne({ _id: new ObjectId(requestId) });
    
    // INVENTORY DEDUCTION: Automated quantity update
    if (status === "ACCEPTED" && borrowRequest.status !== "ACCEPTED") {
      await db.collection("books").updateOne(
        { _id: new ObjectId(borrowRequest.bookId), quantity: { $gt: 0 } },
        { $inc: { quantity: -1 } }
      );
    }

    await db.collection("borrow_requests").updateOne(
      { _id: new ObjectId(requestId) },
      { $set: { status: status } }
    );
    return NextResponse.json({ message: "Success" }, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500, headers: corsHeaders });
  }
}