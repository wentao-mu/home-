type StatusMessageProps = {
  status?: string | string[];
  message?: string | string[];
};

export function StatusMessage({ status, message }: StatusMessageProps) {
  const currentStatus = Array.isArray(status) ? status[0] : status;
  const currentMessage = Array.isArray(message) ? message[0] : message;

  if (!currentStatus) {
    return null;
  }

  const isError = currentStatus === "error";

  return (
    <div
      className={
        isError
          ? "rounded-2xl border border-red-200/80 bg-red-50/80 px-4 py-3 text-sm font-medium text-red-700 shadow-sm"
          : "rounded-2xl border border-green-200/80 bg-green-50/80 px-4 py-3 text-sm font-medium text-green-700 shadow-sm"
      }
    >
      {isError ? currentMessage || "操作失败" : "已保存"}
    </div>
  );
}
