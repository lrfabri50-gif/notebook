'use server';

import { prisma } from '@/lib/prisma';
import { revalidatePath } from 'next/cache';
import { getSession } from '@/lib/auth';

export async function createProduct(formData: FormData) {
  const session = await getSession();
  if (!session?.storeId) throw new Error('Não autorizado');

  const barcode = formData.get('barcode') as string;
  const description = formData.get('description') as string;
  const departmentId = formData.get('departmentId') as string;

  if (!barcode || !description) throw new Error('Campos obrigatórios');

  try {
    await prisma.product.create({
      data: { 
        barcode, 
        description,
        departmentId: departmentId ? departmentId : undefined,
        storeId: session.storeId as string
      },
    });
    revalidatePath('/produtos');
  } catch (err) {
    console.error("Failed to create product", err);
    throw new Error('Erro ao criar produto');
  }
}

export async function deleteProduct(id: string) {
  const session = await getSession();
  if (!session?.storeId) throw new Error('Não autorizado');

  try {
    // Only delete if the product belongs to the user's store
    await prisma.product.delete({
      where: { 
        id,
        storeId: session.storeId as string
      },
    });
    revalidatePath('/produtos');
  } catch (err) {
    console.error("Failed to delete product", err);
    throw new Error('Erro ao excluir produto');
  }
}

export async function clearAllProducts() {
  const session = await getSession();
  if (!session?.storeId || session.role !== 'admin') {
    throw new Error('Apenas administradores podem limpar o catálogo de produtos.');
  }

  const storeId = session.storeId as string;

  try {
    const [deletedCollections, deletedProducts] = await prisma.$transaction([
      prisma.collection.deleteMany({ where: { storeId } }),
      prisma.product.deleteMany({ where: { storeId } }),
    ]);

    revalidatePath('/produtos');
    revalidatePath('/dashboard');
    revalidatePath('/relatorios');
    return {
      success: true,
      deletedProducts: deletedProducts.count,
      deletedCollections: deletedCollections.count,
    };
  } catch (err) {
    console.error('Failed to clear products', err);
    throw new Error('Erro ao limpar catálogo de produtos.');
  }
}
