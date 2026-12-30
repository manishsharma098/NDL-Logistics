"use client";

import { useState, useTransition } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { createDriver, setDriverPassword, updateDriver } from "@/lib/actions/drivers";
import { saveVehicle } from "@/lib/actions/vehicles";
import { saveTrip } from "@/lib/actions/trips";
import { changeDriverPassword, changeOwnerPassword, saveCompany } from "@/lib/actions/settings";
import {
  companySchema,
  createDriverSchema,
  passwordChangeSchema,
  tripSchema,
  updateDriverSchema,
  vehicleSchema,
} from "@/lib/validations";
import { DatePicker, DateTimePicker } from "@/components/ui/date-picker";
import { LocationPicker } from "@/components/maps/location-picker";
import { RouteDistance } from "@/components/maps/route-distance";
import type { PlaceSuggestion } from "@/lib/maps";
import { Alert, Field, Input, Select, Textarea } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { goodsUnits, timeZones, unitLabel, vehicleTypes, type DriverRecord, type VehicleRecord } from "@/types/domain";

function useActionError() {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return { error, message, pending, setError, setMessage, startTransition };
}

export function DriverForm({
  driver,
  vehicles,
}: {
  driver?: DriverRecord;
  vehicles: VehicleRecord[];
}) {
  const state = useActionError();
  const editing = Boolean(driver);
  type DriverValues = z.input<typeof createDriverSchema> & { id?: string };
  const resolver = (
    editing ? zodResolver(updateDriverSchema) : zodResolver(createDriverSchema)
  ) as unknown as Resolver<DriverValues>;
  const form = useForm<DriverValues>({
    resolver,
    defaultValues: {
      id: driver?.id,
      fullName: driver?.name ?? "",
      phone: driver?.phone ?? "",
      email: driver?.email ?? "",
      address: driver?.address ?? "",
      licenceNumber: driver?.licence ?? "",
      licenceExpiry: driver?.licenceExpiry ?? "",
      vehicleId: driver?.vehicleId ?? "",
      password: "",
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => {
        state.setError(null);
        state.setMessage(null);
        state.startTransition(async () => {
          const result = editing ? await updateDriver(values) : await createDriver(values);
          if (!result.ok) state.setError(result.error);
          else if (result.message) state.setMessage(result.message);
        });
      })}
    >
      {state.error ? <Alert>{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={form.formState.errors.fullName?.message}>
          <Input {...form.register("fullName")} />
        </Field>
        <Field label="Mobile number" error={form.formState.errors.phone?.message}>
          <Input inputMode="numeric" {...form.register("phone")} />
        </Field>
        <Field label="Email (optional)" error={form.formState.errors.email?.message}>
          <Input type="email" {...form.register("email")} />
        </Field>
        <Field label="Licence number" error={form.formState.errors.licenceNumber?.message}>
          <Input {...form.register("licenceNumber")} />
        </Field>
        <Field label="Licence expiry" error={form.formState.errors.licenceExpiry?.message}>
          <Controller
            control={form.control}
            name="licenceExpiry"
            render={({ field }) => <DatePicker value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <Field label="Assigned vehicle" error={form.formState.errors.vehicleId?.message}>
          <Select {...form.register("vehicleId")}>
            <option value="">No vehicle</option>
            {vehicles
              .filter((vehicle) => vehicle.status !== "inactive" && vehicle.status !== "maintenance")
              .map((vehicle) => (
                <option key={vehicle.id} value={vehicle.id}>
                  {vehicle.number}
                  {vehicle.driverName && vehicle.driverId !== driver?.id ? ` · ${vehicle.driverName}` : ""}
                </option>
              ))}
          </Select>
        </Field>
      </div>
      <Field label="Address" error={form.formState.errors.address?.message}>
        <Controller
          control={form.control}
          name="address"
          render={({ field }) => <LocationPicker value={field.value} onChange={field.onChange} placeholder="Search the driver address" />}
        />
      </Field>
      {editing ? null : (
        <Field label="Starting password" error={form.formState.errors.password?.message}>
          <div className="flex gap-2">
            <Input type="text" autoComplete="new-password" {...form.register("password")} />
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
                const bytes = new Uint8Array(8);
                crypto.getRandomValues(bytes);
                const value = `${Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("")}a7`;
                form.setValue("password", value, { shouldValidate: true });
              }}
            >
              Generate
            </Button>
          </div>
        </Field>
      )}
      <Button type="submit" disabled={state.pending}>
        {state.pending ? "Saving…" : editing ? "Save driver" : "Add driver"}
      </Button>
    </form>
  );
}

export function DriverPasswordForm({ driverId }: { driverId: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        setError(null);
        setMessage(null);
        startTransition(async () => {
          const result = await setDriverPassword({ id: driverId, password });
          if (!result.ok) setError(result.error);
          else setMessage(result.message ?? "Password updated.");
        });
      }}
    >
      {error ? <Alert>{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}
      <Field label="New password">
        <Input value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
      </Field>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Updating…" : "Set driver password"}
      </Button>
    </form>
  );
}

export function VehicleForm({
  vehicle,
  drivers,
}: {
  vehicle?: VehicleRecord;
  drivers: DriverRecord[];
}) {
  const state = useActionError();
  const form = useForm({
    resolver: zodResolver(vehicleSchema),
    defaultValues: {
      id: vehicle?.id,
      registrationNumber: vehicle?.number ?? "",
      vehicleType: vehicle?.type ?? "Truck",
      makeModel: vehicle?.makeModel ?? "",
      capacity: vehicle?.capacity ?? "",
      driverId: vehicle?.driverId ?? "",
      status: vehicle && vehicle.status !== "on_trip" ? vehicle.status : "available",
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => {
        state.setError(null);
        state.setMessage(null);
        state.startTransition(async () => {
          const result = await saveVehicle(values);
          if (result && !result.ok) state.setError(result.error);
          else if (result?.message) state.setMessage(result.message);
        });
      })}
    >
      {state.error ? <Alert>{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Vehicle number" error={form.formState.errors.registrationNumber?.message}>
          <Input {...form.register("registrationNumber")} />
        </Field>
        <Field label="Type" error={form.formState.errors.vehicleType?.message}>
          <Select {...form.register("vehicleType")}>
            {vehicleTypes.map((type) => (
              <option key={type}>{type}</option>
            ))}
            <option>Other</option>
          </Select>
        </Field>
        <Field label="Make and model" error={form.formState.errors.makeModel?.message}>
          <Input {...form.register("makeModel")} />
        </Field>
        <Field label="Capacity" error={form.formState.errors.capacity?.message}>
          <Input placeholder="16 tonne" {...form.register("capacity")} />
        </Field>
        <Field label="Assigned driver">
          <Select {...form.register("driverId")} disabled={vehicle?.status === "on_trip"}>
            <option value="">No driver</option>
            {drivers
              .filter((driver) => driver.status === "active")
              .map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.name}
                </option>
              ))}
          </Select>
        </Field>
        {vehicle ? (
          <Field label="Status">
            <Select {...form.register("status")} disabled={vehicle.status === "on_trip"}>
              <option value="available">Available</option>
              <option value="maintenance">Maintenance</option>
              <option value="inactive">Inactive</option>
              {vehicle.status === "on_trip" ? <option value="on_trip">On trip</option> : null}
            </Select>
          </Field>
        ) : null}
      </div>
      <Button type="submit" disabled={state.pending || vehicle?.status === "on_trip"}>
        {state.pending ? "Saving…" : vehicle ? "Save vehicle" : "Add vehicle"}
      </Button>
      {vehicle?.status === "on_trip" ? (
        <p className="text-sm text-muted-foreground">This vehicle is on a trip, so assignment and status stay locked.</p>
      ) : null}
    </form>
  );
}

export function TripForm({
  drivers,
  vehicles,
  timezone,
  trip,
}: {
  drivers: DriverRecord[];
  vehicles: VehicleRecord[];
  timezone: string;
  trip?: {
    id: string;
    driverId: string;
    vehicleId: string;
    loadingLocation: string;
    deliveryLocation: string;
    goodsName: string;
    quantity: number;
    weight: number;
    unit: (typeof goodsUnits)[number];
    expectedDeparture: string;
    expectedArrival: string;
    notes: string;
    lockAssignment: boolean;
  };
}) {
  const state = useActionError();
  const [loadingPlace, setLoadingPlace] = useState<PlaceSuggestion | null>(null);
  const [deliveryPlace, setDeliveryPlace] = useState<PlaceSuggestion | null>(null);
  const form = useForm({
    resolver: zodResolver(tripSchema),
    defaultValues: {
      id: trip?.id,
      driverId: trip?.driverId ?? "",
      vehicleId: trip?.vehicleId ?? "",
      loadingLocation: trip?.loadingLocation ?? "",
      deliveryLocation: trip?.deliveryLocation ?? "",
      goodsName: trip?.goodsName ?? "",
      quantity: trip?.quantity ?? 1,
      weight: trip?.weight ?? 1,
      unit: trip?.unit ?? "kg",
      expectedDeparture: trip?.expectedDeparture ?? "",
      expectedArrival: trip?.expectedArrival ?? "",
      notes: trip?.notes ?? "",
    },
  });

  const availableVehicles = vehicles.filter(
    (vehicle) => vehicle.status === "available" || vehicle.id === trip?.vehicleId,
  );

  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => {
        state.setError(null);
        state.setMessage(null);
        state.startTransition(async () => {
          const result = await saveTrip(values);
          if (result && !result.ok) state.setError(result.error);
          else if (result?.message) state.setMessage(result.message);
        });
      })}
    >
      {state.error ? <Alert>{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Driver" error={form.formState.errors.driverId?.message}>
          <Select {...form.register("driverId")} disabled={trip?.lockAssignment}>
            <option value="">Choose a driver</option>
            {drivers.map((driver) => (
              <option key={driver.id} value={driver.id}>
                {driver.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Vehicle" error={form.formState.errors.vehicleId?.message}>
          <Select {...form.register("vehicleId")} disabled={trip?.lockAssignment}>
            <option value="">Choose a vehicle</option>
            {availableVehicles.map((vehicle) => (
              <option key={vehicle.id} value={vehicle.id}>
                {vehicle.number}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Goods" error={form.formState.errors.goodsName?.message}>
          <Input {...form.register("goodsName")} />
        </Field>
        <Field label="Quantity" error={form.formState.errors.quantity?.message}>
          <Input type="number" step="0.001" min="0" {...form.register("quantity")} />
        </Field>
        <Field label="Weight" error={form.formState.errors.weight?.message}>
          <Input type="number" step="0.001" min="0" {...form.register("weight")} />
        </Field>
        <Field label="Unit" error={form.formState.errors.unit?.message}>
          <Select {...form.register("unit")}>
            {goodsUnits.map((unit) => (
              <option key={unit} value={unit}>
                {unitLabel[unit]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Expected departure" error={form.formState.errors.expectedDeparture?.message}>
          <Controller
            control={form.control}
            name="expectedDeparture"
            render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} />}
          />
        </Field>
        <Field label="Expected arrival" error={form.formState.errors.expectedArrival?.message}>
          <Controller
            control={form.control}
            name="expectedArrival"
            render={({ field }) => <DateTimePicker value={field.value} onChange={field.onChange} />}
          />
        </Field>
      </div>
      <Field label="Loading location" error={form.formState.errors.loadingLocation?.message}>
        <Controller
          control={form.control}
          name="loadingLocation"
          render={({ field }) => (
            <LocationPicker
              compact
              value={field.value}
              placeholder="Type loading place, e.g. Mandi"
              onChange={(value) => {
                field.onChange(value);
                if (!loadingPlace || value !== loadingPlace.label) setLoadingPlace(null);
              }}
              onPlace={setLoadingPlace}
            />
          )}
        />
      </Field>
      <Field label="Delivery location" error={form.formState.errors.deliveryLocation?.message}>
        <Controller
          control={form.control}
          name="deliveryLocation"
          render={({ field }) => (
            <LocationPicker
              compact
              value={field.value}
              placeholder="Type delivery place, e.g. Nerchowk"
              onChange={(value) => {
                field.onChange(value);
                if (!deliveryPlace || value !== deliveryPlace.label) setDeliveryPlace(null);
              }}
              onPlace={setDeliveryPlace}
            />
          )}
        />
      </Field>
      <RouteDistance
        from={form.watch("loadingLocation")}
        to={form.watch("deliveryLocation")}
        fromPlace={loadingPlace}
        toPlace={deliveryPlace}
      />
      <Field label="Notes">
        <Textarea {...form.register("notes")} />
      </Field>
      <p className="text-xs text-muted-foreground">Times use the company timezone ({timezone}).</p>
      {trip?.lockAssignment ? (
        <p className="text-sm text-muted-foreground">Driver and vehicle stay locked after photos are added.</p>
      ) : null}
      <Button type="submit" disabled={state.pending}>
        {state.pending ? "Saving…" : trip ? "Save trip" : "Create trip"}
      </Button>
    </form>
  );
}

export function CompanyForm({
  name,
  timezone,
  suspiciousKm,
  threshold,
}: {
  name: string;
  timezone: (typeof timeZones)[number];
  suspiciousKm: number;
  threshold: number;
}) {
  const state = useActionError();
  const form = useForm({
    resolver: zodResolver(companySchema),
    defaultValues: { name, timezone, suspiciousKm, ocrConfidenceThreshold: threshold },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => {
        state.setError(null);
        state.setMessage(null);
        state.startTransition(async () => {
          const result = await saveCompany(values);
          if (!result.ok) state.setError(result.error);
          else state.setMessage(result.message ?? "Saved.");
        });
      })}
    >
      {state.error ? <Alert>{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <Field label="Company name" error={form.formState.errors.name?.message}>
        <Input {...form.register("name")} />
      </Field>
      <Field label="Timezone">
        <Select {...form.register("timezone")}>
          {timeZones.map((zone) => (
            <option key={zone}>{zone}</option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Review distance above (KM)" error={form.formState.errors.suspiciousKm?.message}>
          <Input type="number" min="50" {...form.register("suspiciousKm")} />
        </Field>
        <Field label="KM confidence minimum" error={form.formState.errors.ocrConfidenceThreshold?.message}>
          <Input type="number" step="0.01" min="0.5" max="0.99" {...form.register("ocrConfidenceThreshold")} />
        </Field>
      </div>
      <Button type="submit" disabled={state.pending}>
        {state.pending ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}

export function PasswordForm({ mode }: { mode: "owner" | "driver" }) {
  const state = useActionError();
  const form = useForm({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={form.handleSubmit((values) => {
        state.setError(null);
        state.setMessage(null);
        state.startTransition(async () => {
          const result = mode === "owner" ? await changeOwnerPassword(values) : await changeDriverPassword(values);
          if (!result.ok) state.setError(result.error);
          else {
            state.setMessage(result.message ?? "Password updated.");
            form.reset();
          }
        });
      })}
    >
      {state.error ? <Alert>{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <Field label="Current password" error={form.formState.errors.currentPassword?.message}>
        <Input type="password" autoComplete="current-password" {...form.register("currentPassword")} />
      </Field>
      <Field label="New password" error={form.formState.errors.newPassword?.message}>
        <Input type="password" autoComplete="new-password" {...form.register("newPassword")} />
      </Field>
      <Button type="submit" variant="outline" disabled={state.pending}>
        {state.pending ? "Updating…" : "Update password"}
      </Button>
    </form>
  );
}
