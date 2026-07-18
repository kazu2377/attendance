export function jsonResponse(
  data: unknown,
  options: {
    status?: number;
    headers?: HeadersInit;
  } = {},
) {
  const headers = new Headers(options.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", "no-store");

  return new Response(JSON.stringify(data), {
    status: options.status ?? 200,
    headers,
  });
}

export function unauthorizedResponse() {
  return jsonResponse(
    { error: "ログインが必要です。" },
    { status: 401 },
  );
}

export function passwordChangeRequiredResponse() {
  return jsonResponse(
    {
      error: "初期パスワードの変更が必要です。",
      passwordChangeRequired: true,
    },
    { status: 428 },
  );
}
