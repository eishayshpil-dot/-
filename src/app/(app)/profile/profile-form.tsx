"use client";
import { useActionState } from "react";
import { updateProfile } from "@/app/actions/profile";
import { GenrePicker, type Genre } from "@/components/genre-picker";
import { Alert } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";

export function ProfileForm({ genres, profile }: { genres: Genre[]; profile: { display_name: string | null; birth_year: number | null; read_genres: number[]; write_genres: number[] } }) {
  const [state, action] = useActionState(updateProfile, null);
  return (
    <form action={action} className="space-y-6">
      <Field label="שם תצוגה" htmlFor="display_name">
        <Input id="display_name" name="display_name" defaultValue={profile.display_name ?? ""} maxLength={40} required />
      </Field>
      <Field label="שנת לידה" htmlFor="birth_year">
        <Input id="birth_year" name="birth_year" type="number" defaultValue={profile.birth_year ?? ""} required className="w-36" />
      </Field>
      <GenrePicker name="read_genres" genres={genres} defaultValue={profile.read_genres} legend="ז׳אנרים שאני אוהב/ת לקרוא" hint="בלי בחירה, יוצגו פתיחים מכל הז׳אנרים." />
      <GenrePicker name="write_genres" genres={genres} defaultValue={profile.write_genres} legend="ז׳אנרים שאני כותב/ת" />
      {state?.ok ? <Alert tone="ok">נשמר.</Alert> : null}
      {state && !state.ok ? <Alert tone="danger">{state.error}</Alert> : null}
      <SubmitButton>שמירה</SubmitButton>
    </form>
  );
}
