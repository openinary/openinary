"use server";

import { headers } from "next/headers";
import { SITE_URL } from "@openinary/site";

import { startCheckout } from "@/lib/sponsors";

export async function bookSponsor(form: FormData): Promise<{ error: string } | { url: string }> {
  const text = (key: string) => String(form.get(key) ?? "");
  const logo = form.get("logo");
  // Only a dev server comes back to itself: the Host header is the visitor's to set.
  const host = (await headers()).get("host") ?? "";
  const origin = /^localhost:\d+$/.test(host) ? `http://${host}` : SITE_URL;

  try {
    return await startCheckout(
      { name: text("name"), url: text("url"), tagline: text("tagline"), agents: text("agents"), logo: logo instanceof File ? logo : new File([], "") },
      origin,
    );
  } catch (error) {
    console.error("sponsors: checkout failed", error);
    return { error: "The payment page didn't open. Try again, or write to hello@openinary.dev." };
  }
}
