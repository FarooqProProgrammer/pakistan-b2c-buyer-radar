import { ensureAppFolder, listFolderFiles } from "@/lib/google-drive";
import { withDrive } from "@/lib/drive-route";

export async function GET() {
  return withDrive(async ({ access }) => {
    const folder = await ensureAppFolder(access.token);
    return { files: await listFolderFiles(access.token, folder) };
  });
}
