"use client";

import { useMemo, useState } from "react";
import {
  formatDays,
  formatPeriods,
  reportStatusLabels,
  reportTypeLabels,
} from "@/lib/attendance/display";
import type { StudentReport } from "@/lib/dashboard/student";

function statusClass(status: string) {
  if (status === "adjusted" || status === "cancelled") return "badge badge-muted";
  if (status === "confirmed" || status === "public_confirmed") {
    return "badge badge-success";
  }
  return "badge";
}

export function HistoryTable({ reports }: { reports: StudentReport[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");

  const filteredReports = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("ja");
    return reports.filter((report) => {
      const typeLabel = reportTypeLabels[report.reportType] ?? report.reportType;
      const matchesKind = kind === "all" || report.reportType === kind;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        `${typeLabel} ${report.reason} ${report.note ?? ""}`
          .toLocaleLowerCase("ja")
          .includes(normalizedQuery);
      return matchesKind && matchesQuery;
    });
  }, [kind, query, reports]);

  return (
    <>
      <div className="filter-row">
        <div className="search-wrap">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="理由・区分で検索"
          />
        </div>
        <select
          aria-label="区分で絞り込み"
          value={kind}
          onChange={(event) => setKind(event.target.value)}
        >
          <option value="all">すべての区分</option>
          <option value="absent">欠席</option>
          <option value="late">遅刻</option>
          <option value="early_leave">早退</option>
          <option value="public_absence">公欠</option>
        </select>
      </div>
      <div className="table-card">
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>届出日</th>
                <th>区分</th>
                <th>対象</th>
                <th>理由</th>
                <th>換算</th>
                <th>状態</th>
              </tr>
            </thead>
            <tbody>
              {filteredReports.length === 0 ? (
                <tr>
                  <td colSpan={6}>条件に一致する届出はありません。</td>
                </tr>
              ) : (
                filteredReports.map((report) => (
                  <tr key={report.id}>
                    <td className="number">
                      {report.attendanceDate.replaceAll("-", ".")}
                    </td>
                    <td>
                      {reportTypeLabels[report.reportType] ?? report.reportType}
                    </td>
                    <td className="number">{formatPeriods(report.periods)}</td>
                    <td>{report.reason}</td>
                    <td className="number">
                      {report.reportType === "public_absence"
                        ? "対象外"
                        : `${formatDays(report.absenceDays)}日`}
                    </td>
                    <td>
                      <span className={statusClass(report.status)}>
                        {reportStatusLabels[report.status] ?? report.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
