import TemplatesManager from './TemplatesManager';

export const dynamic = 'force-dynamic';

export default function TemplatesPage() {
  return (
    <div className="max-w-7xl mx-auto p-6">
      <TemplatesManager />
    </div>
  );
}
