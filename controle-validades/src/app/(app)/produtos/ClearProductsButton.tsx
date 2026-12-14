'use client';

import React, { useState } from 'react';
import { Trash2, AlertTriangle, Loader2, X } from 'lucide-react';
import { clearAllProducts } from './actions';
import { useRouter } from 'next/navigation';

export default function ClearProductsButton({ totalCount }: { totalCount: number }) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  if (totalCount <= 0) return null;

  const handleConfirm = async () => {
    setIsLoading(true);
    try {
      const res = await clearAllProducts();
      alert(
        `Limpeza concluída! ${res.deletedProducts} produto(s) e ${res.deletedCollections} coleta(s) removidos. Agora você pode importar a nova lista CSV.`
      );
      setIsOpen(false);
      router.refresh();
    } catch (err: any) {
      alert(err?.message || 'Erro ao limpar produtos.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
        title="Apagar todos os produtos desta loja para importar uma lista nova"
      >
        <Trash2 className="w-4 h-4" /> Limpar Lista
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl relative">
            <button
              type="button"
              onClick={() => !isLoading && setIsOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 disabled:opacity-50"
              disabled={isLoading}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Limpar todos os produtos?</h3>
            </div>

            <p className="text-sm text-slate-600 mb-6">
              Isso vai remover todos os <strong>{totalCount.toLocaleString('pt-BR')}</strong> produto(s) cadastrados
              e suas coletas de validade nesta loja para você importar uma lista nova do zero. Os departamentos
              e usuários continuam salvos.
            </p>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={isLoading}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={isLoading}
                className="px-4 py-2 rounded-lg text-sm font-bold text-white bg-red-600 hover:bg-red-700 transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Limpando...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" /> Sim, limpar tudo
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
