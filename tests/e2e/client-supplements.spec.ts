import { expect, test } from "@playwright/test";
import { login, testDb } from "./helpers";

test("Jaime pauta un suplemento a un cliente y el cliente lo ve con su aviso", async ({ browser }) => {
  const db = testDb();
  const { data: profile } = await db.from("profiles").select("id").eq("email", "cliente2@twj.local").single();
  const { data: client } = await db.from("clients").select("id").eq("profile_id", profile!.id).single();
  const name = `Creatina ${Date.now() % 100000}`;

  // 1) Jaime, en la pestaña Nutrición del cliente
  const jaime = await (await browser.newContext()).newPage();
  await login(jaime, "jaime@twj.local");
  await jaime.goto(`/panel/clientes/${client!.id}/nutricion`);
  const addButton = jaime.getByRole("button", { name: "Añadir suplemento" });
  if (await addButton.isVisible().catch(() => false)) await addButton.click();
  await jaime.getByLabel("Suplemento", { exact: true }).fill(name);
  await jaime.getByLabel("Cantidad").fill("5 g");
  await jaime.getByLabel("Cuándo").fill("Cada día, con el desayuno");
  await jaime.getByLabel("Notas para el cliente (opcional)").fill("Con agua");
  const linkSelect = jaime.getByLabel("Enlace de compra (opcional)");
  const linkOptions = await linkSelect.locator("option").allTextContents();
  if (linkOptions.length > 1) await linkSelect.selectOption({ index: 1 });
  await jaime.getByRole("button", { name: "Añadir a su pauta" }).click();
  await expect(jaime.getByText("Suplemento añadido. Le hemos avisado.")).toBeVisible();
  await expect(jaime.getByRole("list", { name: "Pauta de suplementos" })).toContainText(`${name} · 5 g`);

  // Y la puede cambiar
  await jaime.getByRole("button", { name: `Editar ${name}` }).click();
  await jaime.getByLabel("Cantidad").fill("3 g");
  await jaime.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(jaime.getByRole("list", { name: "Pauta de suplementos" })).toContainText(`${name} · 3 g`);

  // 2) El cliente la ve en Comida → Suplementos y tiene el aviso
  const page = await (await browser.newContext()).newPage();
  await login(page, "cliente2@twj.local");
  await page.goto("/comida/suplementos");
  const mine = page.getByRole("region", { name: "Tu pauta" });
  await expect(mine).toContainText(`${name} · 3 g`);
  await expect(mine).toContainText("Cada día, con el desayuno");
  await expect(mine).toContainText("Con agua");
  if (linkOptions.length > 1) await expect(mine.getByRole("link", { name: "Comprar en HSN" })).toBeVisible();
  const { data: notes } = await db
    .from("notifications")
    .select("title")
    .eq("profile_id", profile!.id)
    .eq("type", "supplements_updated")
    .ilike("body", `${name}%`);
  expect(notes?.map((n) => n.title).sort()).toEqual([
    "Jaime ha cambiado tu pauta de suplementos",
    "Jaime te ha añadido un suplemento",
  ]);
  // El cliente no puede cambiarla: no hay botones de editar
  await expect(page.getByRole("button", { name: `Editar ${name}` })).toHaveCount(0);

  // 3) Jaime la quita
  jaime.on("dialog", (d) => void d.accept());
  await jaime.getByRole("button", { name: `Quitar ${name}` }).click();
  await expect(jaime.getByText("Quitado de la pauta")).toBeVisible();
  await page.reload();
  await expect(page.getByText(name)).toHaveCount(0);
});
