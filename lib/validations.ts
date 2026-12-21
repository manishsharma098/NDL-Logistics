import { z } from "zod";
import { goodsUnits, timeZones } from "@/types/domain";

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(72, "Use at most 72 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

const optionalEmail = z
  .string()
  .trim()
  .max(160)
  .refine((value) => value === "" || z.string().email().safeParse(value).success, "Enter a valid email");

const optionalUuid = z.union([z.string().uuid(), z.literal("")]);

export const ownerLoginSchema = z.object({
  email: z.string().trim().email("Enter the owner email"),
  password: z.string().min(8, "Enter your password").max(72),
  next: z.string().optional(),
});

export const driverLoginSchema = z.object({
  phone: z.string().trim().regex(/^[0-9]{8,15}$/, "Enter the mobile number without spaces"),
  password: z.string().min(8, "Enter the password from your owner").max(72),
  next: z.string().optional(),
});

export const forgotSchema = z.object({
  email: z.string().trim().email("Enter the owner email"),
});

export const resetSchema = z.object({
  password: passwordSchema,
});

export const createDriverSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the full name").max(120),
  phone: z.string().trim().regex(/^[0-9]{8,15}$/, "Enter the mobile number without spaces or a country code"),
  email: optionalEmail,
  address: z.string().trim().min(4, "Enter the address").max(300),
  licenceNumber: z.string().trim().min(4, "Enter the licence number").max(40),
  licenceExpiry: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the licence expiry"),
  vehicleId: optionalUuid,
  password: passwordSchema,
});

export const updateDriverSchema = createDriverSchema.omit({ password: true }).extend({
  id: z.string().uuid(),
});

export const driverPasswordSchema = z.object({
  id: z.string().uuid(),
  password: passwordSchema,
});

export const driverStatusSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["active", "inactive"]),
});

export const vehicleSchema = z.object({
  id: z.string().uuid().optional(),
  registrationNumber: z.string().trim().min(4, "Enter the vehicle number").max(20),
  vehicleType: z.string().trim().min(2, "Choose a vehicle type").max(40),
  makeModel: z.string().trim().min(2, "Enter the make and model").max(80),
  capacity: z.string().trim().min(1, "Enter the capacity").max(40),
  driverId: optionalUuid,
  status: z.enum(["available", "maintenance", "inactive"]).optional(),
});

const dateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time");

export const tripSchema = z
  .object({
    id: z.string().uuid().optional(),
    driverId: z.string().uuid("Choose a driver"),
    vehicleId: z.string().uuid("Choose a vehicle"),
    loadingLocation: z.string().trim().min(3, "Enter the loading location").max(160),
    deliveryLocation: z.string().trim().min(3, "Enter the delivery location").max(160),
    goodsName: z.string().trim().min(2, "Enter the goods name").max(120),
    quantity: z.coerce.number().positive("Enter the quantity").max(1000000),
    weight: z.coerce.number().positive("Enter the weight").max(1000000),
    unit: z.enum(goodsUnits),
    expectedDeparture: dateTime,
    expectedArrival: dateTime,
    notes: z.string().trim().max(1000).optional().or(z.literal("")),
  })
  .refine((value) => value.expectedArrival > value.expectedDeparture, {
    message: "Arrival must be after departure",
    path: ["expectedArrival"],
  });

export const deliverySchema = z.object({
  tripId: z.string().uuid(),
  unloadedQuantity: z.coerce.number().min(0, "Enter the unloaded quantity").max(1000000),
  damagedQuantity: z.coerce.number().min(0).max(1000000),
  missingQuantity: z.coerce.number().min(0).max(1000000),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

export const readingSchema = z.object({
  readingId: z.string().uuid(),
  value: z.coerce.number().int("Use a whole number").min(0).max(9999999),
});

export const approveTripSchema = z.object({
  tripId: z.string().uuid(),
  endKm: z.coerce.number().int("Use a whole number").min(0).max(9999999),
});

export const cancelTripSchema = z.object({
  tripId: z.string().uuid(),
  reason: z.string().trim().min(3, "Enter a short reason").max(300),
});

export const locationSchema = z.object({
  tripId: z.string().uuid(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

export const companySchema = z.object({
  name: z.string().trim().min(2, "Enter the company name").max(120),
  timezone: z.enum(timeZones),
  suspiciousKm: z.coerce.number().min(50, "Use at least 50 km").max(10000),
  ocrConfidenceThreshold: z.coerce.number().min(0.5).max(0.99),
});

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(8).max(72),
  newPassword: passwordSchema,
});

export const httpOcrSchema = z.object({
  reading: z.number().int().min(0).max(9999999).nullable(),
  confidence: z.number().min(0).max(1),
  rawText: z.string().max(500).default(""),
});
