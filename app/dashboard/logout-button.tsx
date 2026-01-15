// app/dashboard/logout-button.tsx
export default function LogoutButton() {
  return (
    <form action="/auth/logout" method="post">
      <button
        type="submit"
        className="rounded-2xl border border-gray-200 bg-white px-6 py-3 text-base font-bold shadow-sm hover:bg-gray-50"
      >
        Logout
      </button>
    </form>
  );
}
