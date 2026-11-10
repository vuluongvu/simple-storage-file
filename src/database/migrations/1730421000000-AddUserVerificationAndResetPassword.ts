import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddUserVerificationAndResetPassword1730421000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns('users', [
      new TableColumn({
        name: 'is_verified',
        type: 'tinyint',
        default: 0,
        isNullable: false,
      }),
      new TableColumn({
        name: 'verification_token',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
      new TableColumn({
        name: 'verification_token_expires',
        type: 'datetime',
        precision: 6,
        isNullable: true,
      }),
      new TableColumn({
        name: 'reset_password_token',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
      new TableColumn({
        name: 'reset_password_expires',
        type: 'datetime',
        precision: 6,
        isNullable: true,
      }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('users', 'reset_password_expires');
    await queryRunner.dropColumn('users', 'reset_password_token');
    await queryRunner.dropColumn('users', 'verification_token_expires');
    await queryRunner.dropColumn('users', 'verification_token');
    await queryRunner.dropColumn('users', 'is_verified');
  }
}
