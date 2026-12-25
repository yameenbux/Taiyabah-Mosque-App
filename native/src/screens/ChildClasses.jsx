/* Register a child for a children's class — the Deeni Children's Programme.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The masjid used to take these on a Google Form linked from a poster, so a
 * child's details — including allergies and any disability, which is health
 * data about a minor — sat in a third place outside the masjid's own system.
 * This is the owned replacement: the parent fills it in here, it goes straight
 * to child_class_registrations through register_for_child_class (db/190), and
 * the office reads it in the admin centre. No Google Form, nothing scattered.
 *
 * It is the same shape as the three request forms already in the app (nikāḥ,
 * hall hire, charity collection): the form kit from form.jsx, one locked
 * SECURITY DEFINER write through rpc(), the function's own sentence shown on
 * refusal, and a reference at the end the office can look up.
 *
 * WHAT IS DELIBERATELY NOT HERE. No "is it open" switch: the programme runs
 * every month, year round, so there is no closed state to draw (unlike the
 * imāms' advice or iʿtikāf, which the masjid turns on and off). No file upload.
 * No payment — the classes are free. The rules for every field, and the exact
 * payload, live in childclass.js so a test can reach them without a renderer.
 */
import React, { useState } from "react";
import { View } from "react-native";
import { useApp } from "../store";
import { Screen, Heading, P, Note, Press, tap, open } from "../ui";
import { F, C } from "../theme";
import { Field, Choice, Check, ErrorBox, Submit, Sent } from "../form";
import { rpc } from "../supabase";
import { PROGRAMMES, AGE_MIN, AGE_MAX, validate, buildPayload } from "../childclass";

const PRIVACY = "https://taiyabahapp.ysbdesigns.uk/privacy.html";

export default function ChildClasses() {
  const { t, fs } = useApp();

  const [programme, setProgramme] = useState(null);
  const [child, setChild] = useState({ name: "", age: "", address: "" });
  const [allergies, setAllergies] = useState({ on: null, detail: "" });
  const [disabilities, setDisabilities] = useState({ on: null, detail: "" });
  const [em, setEm] = useState({ name: "", rel: "", phone: "", email: "" });
  const [comments, setComments] = useState("");
  const [consent, setConsent] = useState(false);
  const [bad, setBad] = useState({});
  const [state, setState] = useState({});

  /* The form object childclass.js reads — assembled once so the guard and the
     payload builder see exactly the same thing the screen holds. */
  const form = {
    programme,
    child_name: child.name, child_age: child.age, home_address: child.address,
    allergies: allergies.on === "yes", allergies_detail: allergies.detail,
    disabilities: disabilities.on === "yes", disabilities_detail: disabilities.detail,
    emergency_name: em.name, emergency_relationship: em.rel,
    emergency_phone: em.phone, emergency_email: em.email,
    comments,
    consent,
  };

  const send = async () => {
    const need = validate(form);
    /* The yes/no toggles are the screen's own control, not a childclass.js
       field: an unanswered allergy or disability question is incomplete, so it
       is caught here. A "no" is a real answer; only null (untouched) is bad. */
    if (allergies.on === null) need.allergies = true;
    if (disabilities.on === null) need.disabilities = true;
    setBad(need);
    if (Object.keys(need).length)
      return setState({ error: t("childclass.check_the_form",
        "Please choose a group, fill in every question, answer the two yes/no questions, and tick the box to agree.") });

    setState({ sending: true });
    try {
      const r = await rpc("register_for_child_class", buildPayload(form));
      /* rpc() answers { ok, data } or { ok:false, message } — never the row.
         On success data carries the CCR- reference and `already` (true when the
         same child was already registered for this group and we updated it). */
      if (!r.ok)
        return setState({ error: r.message || t("childclass.couldnt_send",
          "That didn’t send. Please try again, or speak to the office.") });
      setState({ done: r.data });
    } catch (e) {
      setState({ error: t("childclass.couldnt_send",
        "That didn’t send. Please try again, or speak to the office.") });
    }
  };

  if (state.done)
    return (
      <Screen>
        <Sent title={state.done.already
                 ? t("childclass.registration_updated", "Your registration is updated")
                 : t("childclass.registration_sent", "Your child is registered")}
              body={state.done.already
                 ? t("childclass.updated_body",
                     "We already had this child down for this group, so we’ve updated the details. Keep your reference.")
                 : t("childclass.sent_body",
                     "The masjid has the registration. There is nothing to pay and nothing more to do — keep your reference in case you need to ask about it.")}
              reference={state.done.reference} />
      </Screen>);

  const group = (v, label) => ({ v, t: label });

  return (
    <Screen pad={false}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
        <Heading>{t("childclass.deeni_childrens_programme", "Deeni Children’s Programme")}</Heading>
        <P muted>{t("childclass.intro",
          "Boys’ and girls’ groups for children aged 6–11, on the last Saturday of each month. Register once for the group — you do not need to sign up again each month.")}</P>

        {/* THE GROUP. Two choices, the two the database accepts; nothing else can
            be sent. The girls' and boys' groups are run separately. */}
        <Choice label={t("childclass.which_group", "Which group")}
                value={programme}
                onChange={(v) => { setProgramme(v); setBad(b => ({ ...b, programme: false })); }}
                options={[
                  group("deeni-boys", t("childclass.boys_group", "Boys’ group")),
                  group("deeni-girls", t("childclass.girls_group", "Girls’ group")),
                ]} />
        {bad.programme && <ErrorBox>{t("childclass.choose_a_group", "Please choose a group.")}</ErrorBox>}

        <Heading>{t("childclass.the_child", "The child")}</Heading>
        <Field label={t("childclass.childs_name", "Child’s name")} type="name"
               value={child.name} bad={bad.child_name}
               onChange={(v) => setChild(s => ({ ...s, name: v }))} />
        <Field label={t("childclass.childs_age", "Child’s age")} type="num"
               value={child.age} bad={bad.child_age}
               hint={t("childclass.age_hint", "In years. The programme is for ages 6–11.")}
               onChange={(v) => setChild(s => ({ ...s, age: v.replace(/[^0-9]/g, "").slice(0, 3) }))} />
        <Field label={t("childclass.home_address", "Home address")} type="multi"
               value={child.address} bad={bad.home_address}
               onChange={(v) => setChild(s => ({ ...s, address: v }))} />

        <Heading>{t("childclass.health_and_safety", "Health and safety")}</Heading>
        <Note>{t("childclass.health_note",
          "So the class can keep your child safe. Only the masjid’s administrators see this, and it is deleted after twelve months.")}</Note>
        <Choice label={t("childclass.any_allergies", "Any allergies?")}
                value={allergies.on}
                onChange={(v) => { setAllergies(s => ({ ...s, on: v })); setBad(b => ({ ...b, allergies: false })); }}
                options={[
                  group("no", t("childclass.no", "No")),
                  group("yes", t("childclass.yes", "Yes")),
                ]} />
        {allergies.on === "yes" && (
          <Field label={t("childclass.allergy_details", "Please give details")} type="multi"
                 required={false}
                 value={allergies.detail}
                 onChange={(v) => setAllergies(s => ({ ...s, detail: v }))} />)}
        {bad.allergies && <ErrorBox>{t("childclass.please_answer_this", "Please answer this.")}</ErrorBox>}

        <Choice label={t("childclass.any_disabilities", "Any disabilities or additional needs?")}
                value={disabilities.on}
                onChange={(v) => { setDisabilities(s => ({ ...s, on: v })); setBad(b => ({ ...b, disabilities: false })); }}
                options={[
                  group("no", t("childclass.no", "No")),
                  group("yes", t("childclass.yes", "Yes")),
                ]} />
        {disabilities.on === "yes" && (
          <Field label={t("childclass.disability_details", "Please give details")} type="multi"
                 required={false}
                 value={disabilities.detail}
                 onChange={(v) => setDisabilities(s => ({ ...s, detail: v }))} />)}
        {bad.disabilities && <ErrorBox>{t("childclass.please_answer_this", "Please answer this.")}</ErrorBox>}

        <Heading>{t("childclass.emergency_contact", "Emergency contact")}</Heading>
        <P muted>{t("childclass.emergency_note",
          "The adult the masjid can reach on the day — the parent or guardian giving these details.")}</P>
        <Field label={t("childclass.contact_name", "Name")} type="name"
               value={em.name} bad={bad.emergency_name}
               onChange={(v) => setEm(s => ({ ...s, name: v }))} />
        <Field label={t("childclass.relationship", "Relationship to the child")}
               value={em.rel} bad={bad.emergency_relationship}
               onChange={(v) => setEm(s => ({ ...s, rel: v }))} />
        <Field label={t("childclass.contact_phone", "Phone number")} type="tel"
               value={em.phone} bad={bad.emergency_phone}
               onChange={(v) => setEm(s => ({ ...s, phone: v }))} />
        <Field label={t("childclass.contact_email", "Email")} type="email"
               required={false} value={em.email} bad={bad.emergency_email}
               onChange={(v) => setEm(s => ({ ...s, email: v }))} />

        <Heading>{t("childclass.anything_else", "Anything else")}</Heading>
        <Field label={t("childclass.comments", "Comments or questions")} type="multi"
               required={false} value={comments} onChange={setComments} />

        <Heading>{t("childclass.your_agreement", "Your agreement")}</Heading>
        <Check value={consent} onChange={(v) => { setConsent(v); setBad(b => ({ ...b, consent: false })); }}
               bad={bad.consent}
               label={t("childclass.consent",
                 "I am the parent or guardian of this child. I agree to the masjid keeping these details, including the health information above, to run the class safely and to contact me about it. Only the masjid’s administrators can see them, and they are deleted after twelve months.")} />
        <Press onPress={() => { tap(); open(PRIVACY); }}
          accessibilityRole="link"
          accessibilityLabel={t("privacy.read_the_privacy_notice", "Read the privacy notice")}
          style={{ alignSelf: "flex-start", paddingVertical: 10, minHeight: 44, justifyContent: "center" }}>
          <P style={{ fontFamily: F.sansSemi, color: C.brand600 }}>
            {t("privacy.read_the_privacy_notice", "Read the privacy notice")}</P>
        </Press>

        <ErrorBox>{state.error}</ErrorBox>
        <Note>{t("childclass.free_note", "There is nothing to pay. Registering here is all that is needed.")}</Note>
        <Submit label={t("childclass.register", "Register")} sending={state.sending} onPress={send} />
        <View style={{ height: 24 }} />
      </View>
    </Screen>);
}
