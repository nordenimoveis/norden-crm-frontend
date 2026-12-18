'use client';

import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileUp, Loader2, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/client';
import { assignOwnersCsv, type AssignOwnersResult } from '@/lib/api/leads';

const msg = (e: unknown) => (e instanceof ApiError ? e.message : 'Não foi possível processar o arquivo');

/**
 * Atribui donos a partir da exportação "Gerenciado por" do Imobzi.
 * O arquivo traz o nome do responsável e, abaixo, "Nome";"Email" dos contatos.
 */
export function AssignOwnersView() {
  const qc = useQueryClient();
  const [raw, setRaw] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [overwrite, setOverwrite] = useState(false);
  const [applyNames, setApplyNames] = useState(true);
  const [preview, setPreview] = useState<AssignOwnersResult | null>(null);
  const [applied, setApplied] = useState<AssignOwnersResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = useMutation({
    mutationFn: (dryRun: boolean) => assignOwnersCsv(raw, { dryRun, overwrite, applyNames }),
    onSuccess: (res, dryRun) => {
      setError(null);
      if (dryRun) {
        setPreview(res);
        setApplied(null);
      } else {
        setApplied(res);
        setPreview(null);
        qc.invalidateQueries({ queryKey: ['leads'] });
      }
    },
    onError: (e) => {
      setError(msg(e));
      setPreview(null);
      setApplied(null);
    },
  });

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setPreview(null);
    setApplied(null);
    const reader = new FileReader();
    reader.onload = () => setRaw(String(reader.result ?? ''));
    reader.readAsText(file, 'utf-8');
  }

  function reset() {
    setRaw('');
    setFileName(null);
    setPreview(null);
    setApplied(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  const result = applied ?? preview;

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="text-sm text-muted-foreground">
          No Imobzi, exporte os contatos de cada corretor pelo <span className="font-medium text-foreground">Gerenciado por</span>.
          O arquivo traz o nome do responsável e a lista <code>Nome;Email</code>. A gente casa cada contato pelo{' '}
          <span className="font-medium text-foreground">e-mail</span> e, no que faltar, pelo{' '}
          <span className="font-medium text-foreground">nome</span> (só quando é único na base) e preenche o corretor. Faça um por corretor.
        </p>
        <p className="text-xs text-muted-foreground">
          Por padrão só preenche quem está <span className="font-medium">sem dono</span>. Rode a <span className="font-medium">prévia</span> antes de aplicar.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".csv,.txt,text/csv" onChange={onFile} className="hidden" />
        <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
          <FileUp className="size-4" /> Escolher arquivo CSV
        </Button>
        {fileName && <span className="text-xs text-muted-foreground">{fileName}</span>}
        {raw && (
          <Button type="button" variant="ghost" onClick={reset} className="ml-auto">
            Limpar
          </Button>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">Ou cole o conteúdo do arquivo</label>
        <textarea
          value={raw}
          onChange={(e) => {
            setRaw(e.target.value);
            setPreview(null);
            setApplied(null);
          }}
          rows={7}
          spellCheck={false}
          placeholder={'"Total"\n"206"\nCarolina Kerber\n"Nome";"Email"\n"Fulano de Tal";"fulano@email.com"'}
          className="w-full resize-y rounded-md border border-input bg-card px-3 py-2 font-mono text-xs text-foreground shadow-card outline-none placeholder:text-muted-foreground/60 focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      <div className="space-y-1.5">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={applyNames} onChange={(e) => setApplyNames(e.target.checked)} className="size-4 rounded border-input" />
          Corrigir nomes "placeholder" (N/d, Naoinformado) quando o e-mail der o nome com segurança
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={overwrite} onChange={(e) => setOverwrite(e.target.checked)} className="size-4 rounded border-input" />
          Realinhar também quem já tem <span className="font-medium">outro</span> corretor (espelhar o Imobzi)
        </label>
      </div>

      {error && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" disabled={!raw.trim() || run.isPending} onClick={() => run.mutate(true)}>
          {run.isPending && run.variables === true ? <Loader2 className="size-4 animate-spin" /> : null}
          Pré-visualizar
        </Button>
        <Button type="button" disabled={!raw.trim() || run.isPending} onClick={() => run.mutate(false)}>
          {run.isPending && run.variables === false ? <Loader2 className="size-4 animate-spin" /> : <UserCheck className="size-4" />}
          Aplicar atribuição
        </Button>
      </div>

      {result && <ResultPanel result={result} applied={Boolean(applied)} />}
    </div>
  );
}

function ResultPanel({ result, applied }: { result: AssignOwnersResult; applied: boolean }) {
  if (result.unmatchedManager) {
    return (
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
        <p className="font-medium">Responsável não encontrado no CRM</p>
        <p className="mt-1 text-muted-foreground">
          O arquivo é de <span className="font-medium text-foreground">{result.manager ?? '—'}</span>, mas não há um corretor
          correspondente no CRM. Cadastre o corretor (ou ajuste o nome) e tente de novo.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <CheckCircle2 className={`mt-0.5 size-5 shrink-0 ${applied ? 'text-emerald-600 dark:text-emerald-500' : 'text-muted-foreground'}`} />
        <div className="text-sm">
          <p className="font-medium">
            {applied ? 'Atribuição aplicada' : 'Prévia (nada foi gravado ainda)'} ·{' '}
            <span className="text-foreground">{result.manager}</span> → <span className="text-accent">{result.brokerName}</span>
          </p>
          <p className="text-muted-foreground">
            {applied ? (
              <><span className="font-medium text-foreground">{result.assigned}</span> lead(s) receberam o corretor.</>
            ) : (
              <><span className="font-medium text-foreground">{result.assigned}</span> lead(s) seriam atribuídos.</>
            )}
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs text-muted-foreground sm:grid-cols-3">
        <Row label="Contatos no arquivo" value={result.rows} />
        <Row label="Com e-mail" value={result.withEmail} />
        <Row label="Sem e-mail (ignorados)" value={result.blankEmail} />
        <Row label="Casaram com um lead" value={result.matched} />
        <Row label="…destes, pelo nome" value={result.matchedByName} />
        <Row label="Nome ambíguo (pulado)" value={result.ambiguousName} />
        <Row label="Não encontrado" value={result.notFound} />
        <Row label="Já eram desse corretor" value={result.alreadySame} />
        <Row label="Têm outro corretor" value={result.divergent} />
      </dl>
      {result.divergent > 0 && !applied && (
        <p className="text-xs text-muted-foreground">
          {result.divergent} já têm outro corretor e foram mantidos. Marque “Realinhar…” se quiser espelhar o Imobzi.
        </p>
      )}

      {result.nameSuggestions.length > 0 && (
        <div className="space-y-1.5 border-t border-border pt-3">
          <p className="text-xs font-medium">
            {applied ? (
              <>Nomes corrigidos: <span className="text-foreground">{result.namesApplied}</span></>
            ) : (
              <>Correções de nome propostas (alta confiança): <span className="text-foreground">{result.nameSuggestions.length}</span></>
            )}
          </p>
          <ul className="max-h-56 space-y-0.5 overflow-y-auto text-xs">
            {result.nameSuggestions.map((s) => (
              <li key={s.leadId} className="flex items-center gap-2 text-muted-foreground">
                <span className="truncate line-through decoration-muted-foreground/40">{s.oldName}</span>
                <span aria-hidden>→</span>
                <span className="truncate font-medium text-foreground">{s.newName}</span>
              </li>
            ))}
          </ul>
          {!applied && (
            <p className="text-xs text-muted-foreground">
              {applyNamesHint}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const applyNamesHint = 'Revise a lista. Com "Corrigir nomes" marcado, elas são aplicadas junto com os donos.';

function Row({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border/50 py-1">
      <dt>{label}</dt>
      <dd className="tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
