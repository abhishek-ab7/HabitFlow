'use client';

import { useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { addMonths, format, isSameMonth, startOfMonth } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

export function MonthSelector({ selectedMonth, onMonthChange }: {
  selectedMonth: Date;
  onMonthChange: (date: Date) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(selectedMonth.getFullYear());
  const month = startOfMonth(selectedMonth);
  const today = new Date();
  const nextMonth = addMonths(month, 1);

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) setPickerYear(selectedMonth.getFullYear());
    setOpen(nextOpen);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => onMonthChange(addMonths(month, -1))}>
        <ChevronLeft aria-hidden="true" />
      </Button>
      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" aria-label={`Choose month, ${format(month, 'MMMM yyyy')}`}>
            <Calendar aria-hidden="true" />
            {format(month, 'MMMM yyyy')}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" aria-label="Choose month" className="max-w-[calc(100vw-2rem)] motion-reduce:animate-none">
          <div className="mb-3 flex items-center justify-between">
            <Button variant="ghost" size="icon" aria-label="Previous year" onClick={() => setPickerYear((year) => year - 1)}>
              <ChevronLeft aria-hidden="true" />
            </Button>
            <span aria-live="polite" className="font-semibold tabular-nums">{pickerYear}</span>
            <Button variant="ghost" size="icon" aria-label="Next year" disabled={pickerYear >= today.getFullYear()} onClick={() => setPickerYear((year) => year + 1)}>
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, index) => {
              const option = new Date(pickerYear, index, 1);
              const selected = isSameMonth(option, month);
              return (
                <Button
                  key={index}
                  type="button"
                  variant={selected ? 'default' : 'ghost'}
                  aria-label={format(option, 'MMMM yyyy')}
                  aria-pressed={selected}
                  disabled={option > today}
                  className={cn('min-h-9', selected && 'font-semibold')}
                  onClick={() => {
                    onMonthChange(option);
                    setOpen(false);
                  }}
                >
                  {format(option, 'MMM')}
                </Button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon" aria-label="Next month" disabled={nextMonth > today} onClick={() => onMonthChange(nextMonth)}>
        <ChevronRight aria-hidden="true" />
      </Button>
      {!isSameMonth(month, today) && <Button type="button" variant="outline" size="sm" onClick={() => onMonthChange(today)}>Today</Button>}
    </div>
  );
}
