import React from 'react';
import { Card, CardContent } from '../ui/Card';
import { Skeleton } from '../ui/Skeleton';

export function DashboardSkeleton() {
  return (
    <div className="space-y-8 pb-12" aria-label="Loading dashboard">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 rounded-xl" />
        <Skeleton className="h-4 w-48 rounded-lg" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((idx) => (
          <Card key={idx} className="border-transparent shadow-soft bg-white">
            <CardContent className="p-6 space-y-4">
              <Skeleton className="w-12 h-12 rounded-2xl" />
              <div className="space-y-2">
                <Skeleton className="h-7 w-24 rounded-lg" />
                <Skeleton className="h-4 w-32 rounded" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="h-72 rounded-2xl bg-white shadow-soft p-6 space-y-4">
            <Skeleton className="h-6 w-48 rounded-lg" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
          <div className="h-56 rounded-2xl bg-white shadow-soft p-6 space-y-4">
            <Skeleton className="h-6 w-40 rounded-lg" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        </div>
        <div className="space-y-6">
          <div className="h-64 rounded-2xl bg-white shadow-soft p-6 space-y-3">
            <Skeleton className="h-6 w-36 rounded-lg" />
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
          <div className="h-56 rounded-2xl bg-white shadow-soft p-6 space-y-3">
            <Skeleton className="h-6 w-32 rounded-lg" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
