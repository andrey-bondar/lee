import { Module } from '@nestjs/common';
import { ChatFolderService } from './chat-folder.service';
import { IndexService } from './index.service';
import { NoteWriterService } from './note-writer.service';
import { ProjectNotesService } from './project-notes.service';

@Module({
  providers: [
    NoteWriterService,
    ChatFolderService,
    ProjectNotesService,
    IndexService,
  ],
  exports: [
    NoteWriterService,
    ChatFolderService,
    ProjectNotesService,
    IndexService,
  ],
})
export class ObsidianModule {}
