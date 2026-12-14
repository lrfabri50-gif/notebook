import React from 'react';
import { prisma } from '@/lib/prisma';
import { createProduct, deleteProduct } from './actions';
import { Trash2, Plus, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import ImportButton from './ImportButton';
import ClearProductsButton from './ClearProductsButton';
import { getSession } from '@/lib/auth';
import DepartmentSelect from './DepartmentSelect';
import { redirect } from 'next/navigation';
import Link from 'next/link';

const PAGE_SIZE = 50;

export default async function ProdutosPage(props: {
  searchParams?: Promise<{ barcode?: string; search?: string; page?: string }>;
}) {
  const session = await getSession();
  if (!session || !session.storeId) {
    redirect('/login');
  }

  const storeId = session.storeId as string;

  const searchParams = await props.searchParams;
  const initialBarcode = searchParams?.barcode || '';
  const searchTerm = (searchParams?.search || '').trim();
  const currentPage = Math.max(1, parseInt(searchParams?.page || '1', 10) || 1);

  const whereClause: any = { storeId };
  if (searchTerm) {
    whereClause.OR = [
      { description: { contains: searchTerm, mode: 'insensitive' } },
      { barcode: { contains: searchTerm } },
    ];
  }

  const [products, filteredCount, totalStoreProducts, departments] = await Promise.all([
    prisma.product.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: { department: true },
      take: PAGE_SIZE,
      skip: (currentPage - 1) * PAGE_SIZE,
    }),
    prisma.product.count({ where: whereClause }),
    prisma.product.count({ where: { storeId } }),
    prisma.department.findMany({
      where: { storeId },
      orderBy: { name: 'asc' },
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredCount / PAGE_SIZE));
  const startItem = filteredCount === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(currentPage * PAGE_SIZE, filteredCount);

  const buildPageHref = (pageNum: number) => {
    const params = new URLSearchParams();
    if (searchTerm) params.set('search', searchTerm);
    if (pageNum > 1) params.set('page', String(pageNum));
    const qs = params.toString();
    return qs ? `/produtos?${qs}` : '/produtos';
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow-sm border border-slate-100 flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-800">Produtos</h2>
            <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-2.5 py-0.5 rounded-full">
              {totalStoreProducts.toLocaleString('pt-BR')} {totalStoreProducts === 1 ? 'item' : 'itens'}
            </span>
          </div>
          <p className="text-sm text-slate-500">Gerencie o cadastro de produtos no sistema</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
          <form method="GET" className="relative w-full sm:w-auto">
            <input
              type="text"
              name="search"
              defaultValue={searchTerm}
              placeholder="Buscar por descrição ou código..."
              className="pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all w-full sm:w-64"
            />
            <button type="submit" className="absolute left-3 top-1/2 -translate-y-1/2">
              <Search className="w-4 h-4 text-slate-400" />
            </button>
          </form>
          <div className="flex gap-2 w-full sm:w-auto">
            <ImportButton />
            {session.role === 'admin' && <ClearProductsButton totalCount={totalStoreProducts} />}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Form */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
            <h3 className="font-bold text-slate-800 mb-4">Novo Produto</h3>
            <form action={createProduct} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Cód. Barras</label>
                <input
                  type="text"
                  name="barcode"
                  required
                  defaultValue={initialBarcode}
                  placeholder="7890000000000"
                  className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Descrição</label>
                <input
                  type="text"
                  name="description"
                  required
                  placeholder="Nome do produto"
                  className="w-full px-4 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Departamento</label>
                <DepartmentSelect initialDepartments={departments} />
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover text-white font-bold py-2.5 rounded-lg transition-colors mt-2"
              >
                <Plus className="w-5 h-5" /> Adicionar
              </button>
            </form>
          </div>
        </div>

        {/* List */}
        <div className="lg:col-span-3">
          <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs text-slate-500 uppercase bg-slate-50">
                  <tr>
                    <th className="px-6 py-4">Cód. Barras</th>
                    <th className="px-6 py-4">Descrição</th>
                    <th className="px-6 py-4">Departamento</th>
                    <th className="px-6 py-4 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-6 py-8 text-center text-slate-500">
                        {searchTerm
                          ? `Nenhum produto encontrado para "${searchTerm}".`
                          : 'Nenhum produto cadastrado. Adicione o primeiro ou clique em "Importar CSV".'}
                      </td>
                    </tr>
                  )}
                  {products.map((prod) => (
                    <tr key={prod.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4 font-mono text-slate-600">{prod.barcode}</td>
                      <td className="px-6 py-4 font-medium text-slate-900">{prod.description}</td>
                      <td className="px-6 py-4">
                        {prod.department ? (
                          <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs font-medium">
                            {prod.department.name}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-xs">Sem departamento</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <form action={deleteProduct.bind(null, prod.id)}>
                          <button
                            type="submit"
                            className="text-red-500 hover:text-red-700 p-2 rounded-lg hover:bg-red-50 transition-colors"
                            title="Excluir produto"
                          >
                            <Trash2 className="w-5 h-5" />
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {filteredCount > 0 && (
              <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                <span>
                  Exibindo <strong>{startItem.toLocaleString('pt-BR')}</strong>–<strong>{endItem.toLocaleString('pt-BR')}</strong> de{' '}
                  <strong>{filteredCount.toLocaleString('pt-BR')}</strong> produto(s)
                </span>
                {totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    {currentPage > 1 ? (
                      <Link
                        href={buildPageHref(currentPage - 1)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-medium text-slate-700"
                      >
                        <ChevronLeft className="w-4 h-4" /> Anterior
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed">
                        <ChevronLeft className="w-4 h-4" /> Anterior
                      </span>
                    )}
                    <span className="font-semibold text-slate-700">
                      Página {currentPage} de {totalPages}
                    </span>
                    {currentPage < totalPages ? (
                      <Link
                        href={buildPageHref(currentPage + 1)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 font-medium text-slate-700"
                      >
                        Próxima <ChevronRight className="w-4 h-4" />
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed">
                        Próxima <ChevronRight className="w-4 h-4" />
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
