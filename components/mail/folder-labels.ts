const FOLDER_LABELS: Record<string, string> = {
  inbox: "Entrada",
  starred: "Com estrela",
  sent: "Enviados",
  drafts: "Rascunhos",
  archive: "Arquivo",
  spam: "Spam",
  trash: "Lixo",
}

export function folderLabel(folder: { kind: string; name: string }) {
  return FOLDER_LABELS[folder.kind] ?? folder.name
}
