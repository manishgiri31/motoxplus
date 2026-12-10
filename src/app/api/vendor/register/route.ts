import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { generateVendorCode } from "@/lib/utils";
import { z } from "zod";
import { createOTP } from "@/lib/auth/otp";
import { sendEmail, verifyEmailTemplate, welcomeTemplate } from "@/lib/email";
import { encrypt } from "@/lib/crypto/encryption";
import { checkIPRateLimit } from "@/lib/auth/rate-limit";
import { getClientIP } from "@/lib/auth/middleware";
import { normalizeIndianMobile } from "@/lib/phone";
import { validatePartCategoryIds } from "@/lib/catalog/part-categories";
import { MAX_PART_CATEGORY_IDS } from "@/lib/catalog/part-category-selection";
import { VEHICLE_SEGMENT_VALUES } from "@/lib/catalog/vehicle-segments";
import { optionalGstinSchema } from "@/lib/gst/gstin";

const schema = z.object({
  companyName: z.string().min(2),
  ownerName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(10),
  password: z.string().min(8),
  // Automotive part categories: Category ids from GET /api/part-categories (validated against the live tree below).
  categoryIds: z.array(z.string().min(1).max(64)).min(1).max(MAX_PART_CATEGORY_IDS),
  vehicleSegments: z.array(z.enum(VEHICLE_SEGMENT_VALUES)).min(1).max(VEHICLE_SEGMENT_VALUES.length),
  state: z.string().min(2),
  city: z.string().min(2),
  companyAddress: z.string().optional().or(z.literal("")),
  shopAddress: z.string().optional().or(z.literal("")),
  pincode: z.string().regex(/^[0-9]{6}$/).optional().or(z.literal("")),
  gstNumber: optionalGstinSchema,
  panNumber: z.string().optional(),
  aadhaarNumber: z.string().regex(/^[0-9]{12}$/).optional().or(z.literal("")),
  website: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const ip = getClientIP(req);
  if (!(await checkIPRateLimit(ip, 5, 60))) {
    return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const data = schema.parse(body);

    const categories = await validatePartCategoryIds(data.categoryIds);
    if (!categories.ok) {
      return NextResponse.json({ error: categories.error, field: "categoryIds" }, { status: 400 });
    }

    const normalizedMobile = normalizeIndianMobile(data.phone);
    if (!normalizedMobile) {
      return NextResponse.json({ error: "Invalid Indian mobile number" }, { status: 400 });
    }

    const [existingUser, existingVendor, existingMobile] = await Promise.all([
      prisma.user.findUnique({ where: { email: data.email.toLowerCase() } }),
      prisma.vendor.findUnique({ where: { email: data.email.toLowerCase() } }),
      prisma.user.findUnique({ where: { mobileNumber: normalizedMobile } }),
    ]);

    if (existingUser || existingVendor) {
      return NextResponse.json({ error: "Email already registered" }, { status: 400 });
    }
    if (existingMobile) {
      return NextResponse.json({ error: "Mobile number already registered" }, { status: 400 });
    }

    if (data.gstNumber) {
      const gstConflict = await prisma.vendor.findUnique({ where: { gstNumber: data.gstNumber } });
      if (gstConflict) {
        return NextResponse.json({ error: "GST number already registered" }, { status: 400 });
      }
    }

    const hashedPassword = await bcrypt.hash(data.password, 12);
    const vendorCode = await generateVendorCode();

    const user = await prisma.user.create({
      data: {
        name: data.ownerName,
        email: data.email.toLowerCase(),
        password: hashedPassword,
        role: "VENDOR",
        mobileNumber: normalizedMobile,
        vendor: {
          create: {
            vendorCode,
            companyName: data.companyName,
            ownerName: data.ownerName,
            email: data.email.toLowerCase(),
            phone: normalizedMobile,
            vehicleSegments: Array.from(new Set(data.vehicleSegments)),
            partCategories: { create: categories.ids.map((categoryId) => ({ categoryId })) },
            state: data.state,
            city: data.city,
            address: data.shopAddress || data.companyAddress || null,
            pincode: data.pincode || null,
            status: "PENDING",
            gstNumber: data.gstNumber ?? null,
            panNumber: data.panNumber || null,
            aadhaarNumber: data.aadhaarNumber ? encrypt(data.aadhaarNumber) : null,
            website: data.website || null,
            notes: data.notes || null,
          },
        },
      },
    });

    const otp = await createOTP(user.id, "EMAIL_VERIFICATION");
    const verificationUrl = `${process.env.NEXT_PUBLIC_APP_URL}/verify-email?userId=${user.id}`;

    await sendEmail({
      to: user.email,
      subject: "Verify your email — MOTOXPLUS",
      html: verifyEmailTemplate(user.name || "", verificationUrl, otp),
    }).catch((err) => console.error("[VendorRegister] Failed to send verification email:", err));

    await sendEmail({
      to: user.email,
      subject: "Welcome to MOTOXPLUS India",
      html: welcomeTemplate(user.name || "", user.email, "vendor"),
    }).catch((err) => console.error("[VendorRegister] Failed to send welcome email:", err));

    return NextResponse.json({ success: true, userId: user.id, email: user.email });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message || "Invalid form data" }, { status: 400 });
    }
    console.error("Vendor registration error:", error);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
