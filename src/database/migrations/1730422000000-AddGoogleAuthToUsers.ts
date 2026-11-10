import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from 'typeorm';

export class AddGoogleAuthToUsers1730422000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns('users', [
      new TableColumn({
        name: 'google_id',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
      new TableColumn({
        name: 'avatar_url',
        type: 'varchar',
        length: '500',
        isNullable: true,
      }),
    ]);

    await queryRunner.createIndex(
      'users',
      new TableIndex({
        name: 'UQ_users_google_id',
        columnNames: ['google_id'],
        isUnique: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropIndex('users', 'UQ_users_google_id');
    await queryRunner.dropColumn('users', 'avatar_url');
    await queryRunner.dropColumn('users', 'google_id');
  }
}
