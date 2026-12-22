"use client";

import { Button } from "@repo/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@repo/ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@repo/ui/dropdown";
import { Input } from "@repo/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/tabs";
import { Toaster, toast } from "@repo/ui/toast";
import { Tooltip } from "@repo/ui/tooltip";

export function Gallery() {
  return (
    <main id="main" className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-10">
      <h1>Components</h1>
      <Button variant="secondary" onClick={() => document.documentElement.classList.toggle("dark")}>
        Toggle dark mode
      </Button>

      <section className="flex flex-wrap gap-2" aria-label="Buttons">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button size="sm" disabled>
          Disabled
        </Button>
      </section>

      <label className="flex flex-col gap-1 text-sm">
        Workflow name
        <Input placeholder="Untitled workflow" />
      </label>

      <div className="flex flex-wrap gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">Open dialog</Button>
          </DialogTrigger>
          <DialogContent title="Delete draft?" description="This is a demo; nothing is deleted.">
            <DialogClose asChild>
              <Button size="sm">Close</Button>
            </DialogClose>
          </DialogContent>
        </Dialog>

        <Dropdown>
          <DropdownTrigger asChild>
            <Button variant="secondary">Open menu</Button>
          </DropdownTrigger>
          <DropdownContent>
            <DropdownItem>Rename</DropdownItem>
            <DropdownItem>Duplicate</DropdownItem>
          </DropdownContent>
        </Dropdown>

        <Tooltip content="Validates the graph">
          <Button variant="secondary">Hover for tooltip</Button>
        </Tooltip>

        <Button variant="secondary" onClick={() => toast("Draft saved")}>
          Show toast
        </Button>
      </div>

      <Tabs defaultValue="config">
        <TabsList aria-label="Node settings">
          <TabsTrigger value="config">Config</TabsTrigger>
          <TabsTrigger value="errors">Errors</TabsTrigger>
        </TabsList>
        <TabsContent value="config">Node configuration.</TabsContent>
        <TabsContent value="errors">No errors.</TabsContent>
      </Tabs>

      <Toaster />
    </main>
  );
}
