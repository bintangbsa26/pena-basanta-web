import { getDb } from "./index";

async function main() {
  await getDb();
  console.log("Database Pena Basanta siap dan data awal terverifikasi.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Gagal inisialisasi database:", err);
  process.exit(1);
});
