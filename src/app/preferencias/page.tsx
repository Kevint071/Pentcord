import { redirect } from "next/navigation";

/** Preferencias se unió a Ajustes; los enlaces antiguos siguen valiendo. */
export default function Page() {
  redirect("/cuenta");
}
