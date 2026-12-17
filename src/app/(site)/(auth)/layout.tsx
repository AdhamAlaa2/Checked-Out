export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="container-page flex min-h-[70vh] items-center justify-center py-12">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
