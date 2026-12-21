"use client";
import { useCallback, useState } from "react";
import { deleteAddress, makeDefaultAddress } from "@/app/actions/account";
import { Badge, buttonClass } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { PlusIcon } from "@/components/icons";
import { AddressForm, type AddressData } from "../account-forms";

function AddressCard({ a }: { a: AddressData }) {
  const [editing, setEditing] = useState(false);
  const done = useCallback(() => setEditing(false), []);
  if (editing)
    return (
      <li className="surface pad-5 sm:col-span-2">
        <h2 className="mb-4 font-semibold">Edit address</h2>
        <AddressForm address={a} onDone={done} />
      </li>
    );
  return (
    <li className="surface pad-5 flex flex-col text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <Badge tone="neutral">{a.label}</Badge>
        {a.isDefault && <Badge tone="brand">Default</Badge>}
      </p>
      <p className="mt-3 font-semibold text-ink">{a.name}</p>
      <address className="mt-0.5 not-italic leading-relaxed text-ink-2">
        {a.line1}
        {a.line2 && <><br />{a.line2}</>}
        <br />
        {a.city}, {a.state} {a.postal}
      </address>
      <p className="tabular mt-1 text-muted">+91 {a.phone.replace(/(\d{5})(\d{5})/, "$1 $2")}</p>
      <div className="mt-auto flex flex-wrap gap-1 pt-4">
        <button type="button" onClick={() => setEditing(true)} className={buttonClass("secondary", "sm")}>Edit</button>
        {!a.isDefault && (
          <form action={makeDefaultAddress}>
            <input type="hidden" name="id" value={a.id} />
            <SubmitButton variant="ghost" size="sm">Set as default</SubmitButton>
          </form>
        )}
        <form
          action={deleteAddress}
          onSubmit={(e) => {
            if (!confirm(`Delete the ${a.label.toLowerCase()} address for ${a.name}?`)) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={a.id} />
          <SubmitButton variant="ghost" size="sm" className="text-red-700 hover:bg-red-50 hover:text-red-800">Delete</SubmitButton>
        </form>
      </div>
    </li>
  );
}

export function AddressBook({ addresses }: { addresses: AddressData[] }) {
  const [adding, setAdding] = useState(addresses.length === 0);
  const done = useCallback(() => setAdding(false), []);
  const full = addresses.length >= 10;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {addresses.map((a) => <AddressCard key={`${a.id}-${a.isDefault}`} a={a} />)}
      {adding ? (
        <li className="surface pad-5 sm:col-span-2">
          <h2 className="mb-4 font-semibold">New address</h2>
          <AddressForm onDone={done} isFirst={addresses.length === 0} />
        </li>
      ) : (
        !full && (
          <li>
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="surface pad-5 flex h-full min-h-44 w-full flex-col items-center justify-center gap-2 border-dashed border-field text-sm font-semibold text-ink-2 transition-colors hover:border-ink-2 hover:text-ink"
            >
              <PlusIcon />
              Add a new address
            </button>
          </li>
        )
      )}
    </ul>
  );
}
