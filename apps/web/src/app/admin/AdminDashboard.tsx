"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PaginationControls from "@/components/PaginationControls";
import { ApiError, apiRequest } from "@/lib/api";
import type { PaginationInfo } from "@/lib/api";
import type { ScholarshipRecord } from "@/lib/student";
import styles from "./AdminDashboard.module.css";

export default function AdminDashboard() {
  const [scholarships, setScholarships] = useState<ScholarshipRecord[]>([]);
  const [pagination, setPagination] = useState<PaginationInfo>({
    currentPage: 1,
    pageSize: 20,
    totalRecords: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [reload, setReload] = useState(0);
  const [loadedRequestKey, setLoadedRequestKey] = useState("");
  const [error, setError] = useState("");
  const [loginRequired, setLoginRequired] = useState(false);
  const requestKey = `${page}:${pageSize}:${reload}`;
  const loading = loadedRequestKey !== requestKey;
  const visibleError = loading ? "" : error;

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<{
      scholarships: ScholarshipRecord[];
      pagination: PaginationInfo;
    }>(`admin/scholarships?page=${page}&limit=${pageSize}`, {
      signal: controller.signal,
    })
      .then((response) => {
        setScholarships(response.scholarships);
        setPagination(response.pagination);
        setError("");
        setLoginRequired(false);
      })
      .catch((requestError) => {
        if (controller.signal.aborted) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Could not load scholarships.",
        );
        setLoginRequired(
          requestError instanceof ApiError && requestError.status === 401,
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadedRequestKey(requestKey);
        }
      });
    return () => controller.abort();
  }, [page, pageSize, reload, requestKey]);

  async function deleteScholarship(item: ScholarshipRecord) {
    if (!window.confirm(`Delete "${item.title}"? This cannot be undone.`)) {
      return;
    }
    setError("");
    try {
      await apiRequest(`admin/scholarships/${item._id}`, { method: "DELETE" });
      setReload((value) => value + 1);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not delete the scholarship.",
      );
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Administration</p>
          <h1>Scholarship dashboard</h1>
          <p>Manage the scholarship listings available to students.</p>
        </div>
        <Link className={styles.addButton} href="/admin/add-scholarship">
          Add scholarship
        </Link>
      </header>

      {visibleError && (
        <div className={styles.message} role="alert">
          <p>{visibleError}</p>
          {loginRequired && <Link href="/admin/login">Admin sign in</Link>}
          {!loginRequired && (
            <button
              type="button"
              onClick={() => setReload((value) => value + 1)}
            >
              Try again
            </button>
          )}
        </div>
      )}

      <section className={styles.tablePanel} aria-labelledby="list-title">
        <div className={styles.tableHeader}>
          <h2 id="list-title">All scholarships</h2>
          {!loading && !error && <span>{pagination.totalRecords} total</span>}
        </div>
        {loading ? (
          <p className={styles.empty}>Loading scholarship records...</p>
        ) : scholarships.length > 0 ? (
          <div className={styles.tableScroll}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Scholarship</th>
                  <th scope="col">Type</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Deadline</th>
                  <th scope="col">Region</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {scholarships.map((item) => (
                  <tr key={item._id}>
                    <td>
                      <strong>{item.title}</strong>
                      <span>{item.About ?? ""}</span>
                    </td>
                    <td className={styles.capitalize}>{item.type}</td>
                    <td>₹{Number(item.Amount).toLocaleString("en-IN")}</td>
                    <td>
                      {item.Deadline
                        ? new Intl.DateTimeFormat("en-IN", {
                            dateStyle: "medium",
                            timeZone: "UTC",
                          }).format(new Date(item.Deadline))
                        : "Not specified"}
                    </td>
                    <td>{item.Region || "—"}</td>
                    <td>
                      <div className={styles.actions}>
                        <Link href={`/admin/edit-scholarship/${item._id}`}>
                          Edit
                        </Link>
                        <button
                          type="button"
                          className={styles.delete}
                          onClick={() => deleteScholarship(item)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !error ? (
          <div className={styles.empty}>
            <h3>No scholarships found</h3>
            <p>Add the first scholarship to get started.</p>
            <Link href="/admin/add-scholarship">Add scholarship</Link>
          </div>
        ) : null}
      </section>
      {!visibleError && (
        <PaginationControls
          pagination={pagination}
          loading={loading}
          onNavigate={(nextPage, nextPageSize) => {
            setPage(nextPage);
            setPageSize(nextPageSize);
            setPagination((current) => {
              const totalPages = Math.ceil(
                current.totalRecords / nextPageSize,
              );
              return {
                ...current,
                currentPage: nextPage,
                pageSize: nextPageSize,
                totalPages,
                hasNextPage: nextPage < totalPages,
                hasPreviousPage: nextPage > 1,
              };
            });
          }}
        />
      )}
    </main>
  );
}
