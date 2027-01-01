interface PanelAlertProps {
  message: string;
}

export function PanelAlert({ message }: PanelAlertProps) {
  return (
    <p className="mb-3 font-medium text-error" role="alert">
      {message}
    </p>
  );
}
