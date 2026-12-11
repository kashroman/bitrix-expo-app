import { AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { accreditationDeadlineGroups, accreditationGroupWarning } from "@/lib/accreditation";
import { getAccreditationFieldMapSync } from "@/lib/expo-accreditation-fields";
import type { ExpoItem } from "@/lib/expo-data";

export function AccreditationCard({ expo }: { expo: ExpoItem }) {
  const groups = accreditationDeadlineGroups(expo);
  const fieldsIncomplete = Object.keys(getAccreditationFieldMapSync()).length < 12;
  return (
    <Card data-testid="accreditation-card">
      <CardHeader><CardTitle className="text-base">Сроки аккредитации</CardTitle></CardHeader>
      <CardContent>
        {groups.length === 0 && fieldsIncomplete ? (
          <p className="text-sm text-amber-800">Не удалось загрузить все поля аккредитации. Обновите страницу и проверьте соединение с Битриксом.</p>
        ) : groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">Сроки пока не заполнены в карточке выставки.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[400px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b">
                  <th className="pb-2 pr-3 font-medium">Тип</th>
                  <th className="px-2 pb-2 font-medium text-emerald-800">0% до</th>
                  <th className="px-2 pb-2 font-medium text-amber-800">+50% с</th>
                  <th className="pl-2 pb-2 font-medium text-red-800">+100% с</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => {
                  const date = (level: "base" | "fifty" | "hundred") =>
                    group.deadlines.find((entry) => entry.level === level)?.date.toLocaleDateString("ru-RU") ?? "—";
                  const warning = accreditationGroupWarning(group);
                  return (
                    <tr key={group.key} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">
                        {group.label}
                        {warning ? <span className="ml-1 inline-flex text-amber-700" title={warning} aria-label={warning}><AlertTriangle className="h-4 w-4" /></span> : null}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">{date("base")}</td>
                      <td className="whitespace-nowrap px-2 py-2">{date("fifty")}</td>
                      <td className="whitespace-nowrap pl-2 py-2">{date("hundred")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {groups.some(accreditationGroupWarning) ? (
              <p className="mt-2 text-xs text-amber-800">Проверьте порядок дат в отмеченных строках. Для них полосы на диаграмме не строятся.</p>
            ) : null}
            {fieldsIncomplete ? (
              <p className="mt-2 text-xs text-amber-800">Некоторые поля аккредитации не удалось загрузить. Данные могут быть неполными.</p>
            ) : null}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
