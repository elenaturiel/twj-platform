import { expect, test } from "@playwright/test";
import { buildRunFit } from "../../src/domain/activity/fixtures/build-fit";
import { login, testDb } from "./helpers";

test("el cliente sube una carrera de su Garmin y Jaime ve todas las métricas", async ({ browser }) => {
  const db = testDb();
  const { data: profile } = await db.from("profiles").select("id").eq("email", "cliente4@twj.local").single();
  const { data: client } = await db.from("clients").select("id").eq("profile_id", profile!.id).single();
  // Una hora distinta en cada ejecución (la misma actividad no se puede subir dos veces)
  const start = new Date(Date.now() - (2 + Math.floor(Math.random() * 500)) * 3600_000);
  start.setUTCSeconds(0, 0);
  const fit = Buffer.from(buildRunFit(start));

  // 1) El cliente sube el .FIT desde su historial
  const page = await (await browser.newContext()).newPage();
  await login(page, "cliente4@twj.local");
  await page.goto("/entreno");
  await page.getByRole("link", { name: "Subir actividad del reloj" }).click();
  await expect(page).toHaveURL(/\/entreno\/historial/);
  await page.getByLabel("Archivo de la actividad").setInputFiles({
    name: "carrera.fit",
    mimeType: "application/octet-stream",
    buffer: fit,
  });
  const preview = page.getByLabel("Vista previa de la actividad");
  await expect(preview).toContainText("2,00 km · 10:00 · 5:00/km · 140 ppm de media");

  // La marca como una sesión de su plan
  const session = page.getByLabel("¿Es una sesión de tu plan?");
  const options = await session.locator("option").allTextContents();
  const planOption = options.find((o) => o.startsWith("Sí: "));
  if (planOption) await session.selectOption({ label: planOption });
  await page.getByLabel("Comentario para Jaime (opcional)").fill("Piernas muy bien");
  await page.getByRole("button", { name: "Guardar actividad" }).click();
  await expect(page.getByText("Actividad guardada. Jaime ya la puede ver.")).toBeVisible({ timeout: 15_000 });

  const { data: saved } = await db
    .from("activities")
    .select("id, avg_cadence, distance_m, avg_hr, workout_log_id, workout_logs(session_id)")
    .eq("client_id", client!.id)
    .eq("started_at", start.toISOString())
    .single();
  expect(saved).toMatchObject({ avg_cadence: 170, distance_m: 2000, avg_hr: 140 });
  if (planOption) expect((saved!.workout_logs as unknown as { session_id: string } | null)?.session_id).toBeTruthy();

  // Subirla otra vez no la duplica
  await page.getByLabel("Archivo de la actividad").setInputFiles({
    name: "carrera.fit",
    mimeType: "application/octet-stream",
    buffer: fit,
  });
  await page.getByRole("button", { name: "Guardar actividad" }).click();
  await expect(page.getByText("Esta actividad ya la habías subido.")).toBeVisible();

  // 2) Jaime la ve en la ficha del cliente, con vueltas y métricas avanzadas
  const jaime = await (await browser.newContext()).newPage();
  await login(jaime, "jaime@twj.local");
  await jaime.goto(`/panel/clientes/${client!.id}/entreno`);
  const card = jaime.getByRole("article").filter({ hasText: "Piernas muy bien" });
  await expect(card).toContainText("2,00 km");
  await expect(card).toContainText("5:00/km");
  await expect(card).toContainText("170 pasos/min");
  await expect(card).toContainText("Tiempo de contacto con el suelo");
  await card.getByText("Ver gráficas y vueltas").click();
  await expect(card.getByRole("table")).toContainText("130");
  await expect(card.getByText("Pulso (ppm)")).toBeVisible();

  const { data: notes } = await db
    .from("notifications")
    .select("title, body")
    .ilike("title", "%del reloj%")
    .eq("client_id", client!.id)
    .order("created_at", { ascending: false })
    .limit(1);
  expect(notes?.[0]?.body).toContain("2,00 km · 10:00 · 5:00/km · 140 ppm");

  // 3) El cliente la puede borrar (y se limpia la sesión marcada para no afectar a otros tests)
  page.on("dialog", (d) => void d.accept());
  await page.reload();
  await page.getByRole("article").filter({ hasText: "Piernas muy bien" }).getByLabel("Borrar actividad").click();
  await expect(page.getByText("Actividad borrada")).toBeVisible();
  if (saved!.workout_log_id) await db.from("workout_logs").delete().eq("id", saved!.workout_log_id);
});
